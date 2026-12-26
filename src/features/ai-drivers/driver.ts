import { clamp, clamp01, lerp, smoothstep, wrapAngle } from '@/shared';
import type { LinePoint } from '@/features/tracks';
import { planJumps } from './jumps';
import type { Plan } from './pit';
import { createPitPlanner } from './pit';
import { createSpeedProfile } from './profile';
import type { Road } from './traffic';
import { createTraffic } from './traffic';
import { styleOf } from './tuning';
import type { AiDriver, AiOptions, AiSituation, Rival } from './types';

/** The kinds of slip a driver makes. */
const Slip = { None: 0, LateBraking: 1, RunWide: 2, Lift: 3 } as const;

/** Metres before a lip from which a driver keeps the car straight. */
const SQUARE_UP = 2.2;
/** Metres between two mistakes of a novice, on average. */
const NOVICE_LAPSE = 110;
/** Acceleration any car can count on up to a lip, m/s2. */
const RUN_UP = 4;
/** Metres from the line over which a quick starter keeps the trigger pulled all the way. */
const GETAWAY = 12;

const point = (): LinePoint => ({ x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 });

/**
 * A driver at a transmitter: it sees where the car is and moves steering wheel and trigger, nothing
 * else. Speed comes from a plan made once for this car, everything else from what happens around it.
 */
export const createAiDriver = ({ track, car, difficulty, skill, standing, rng, box, rivals, ownClock = true, novice = false, habit }: AiOptions): AiDriver => {
  const style = styleOf(difficulty, habit);
  const { center, racing, ground } = track;
  const length = center.length;
  const jumps = planJumps(track, style.overshoot);
  // Beginners in a marshal's care get lost in ways of their own.
  const lineShare = style.line * (novice ? 1 : 1 - style.astray * (1 - standing));
  const profile = createSpeedProfile(track, car, style, skill, jumps, 1 - style.spread * (1 - standing));
  const pit = createPitPlanner(track, car, box, rivals);
  const traffic = createTraffic(car, rivals, length, style);
  const { hull, steering, wheelbase, cgHeight } = car.params;
  const every = novice ? NOVICE_LAPSE : style.lapse;
  const carefree = style.mistakes * (1.25 - 0.6 * skill);
  /** Deceleration a full pull of the brake gives, m/s2. */
  const stopping = car.params.brakes.torque / (car.params.wheelRadiusRear * car.params.mass);

  /** Seconds the engine needs to answer the trigger. */
  const foresight = car.powertrain.state.type === 'nitro' ? 0.09 : 0;

  const rearDrive = car.params.drive.front === 0;

  const here = point();
  const ahead = point();
  const plan: Plan = { offset: 0, cap: 0, push: 1 };
  const road: Road = { half: 1, tx: 0, tz: 1, turn: 0, turnIn: Infinity, qualifying: false };

  let prevS = Number.NaN;
  let travelled = 0;
  let fresh = true;
  let launched = false;
  /** The double being driven through instead of jumped. */
  let rolling = -1;
  let sinceRelease = 0;
  let launchOffset = 0;
  let launchAt = 0;
  let shift = 0;
  let steer = 0;
  let wants = false;
  let stuck = 0;
  let reverse = 0;
  let attempts = 0;
  let flipped = 0;
  let lost = 0;
  let mark = 0;
  let idle = 0;
  let airGrace = 0;
  let sample = 0;
  let speedBefore = 0;
  let sinceIncident = 0;
  let nextSlip = rng.range(10, 30);
  let slip: number = Slip.None;
  let slipUntil = 0;
  /** Where the next lapse is due, not known before the race is on. */
  let nextLapse = -1;
  /** Seconds of a lapse left. */
  let frozen = 0;
  /** What the thumb does in a lapse: nothing, or full lock the wrong way. */
  let muddled = 0;
  /** Below this speed a novice in a lapse has hit something, lets go of everything and shouts for help. */
  let helpless = 0;

  const signed = (a: number): number => a - length * Math.round(a / length);

  /** Held on the grid, in the box or in a marshal's hands: hands off and start afresh. */
  const rest = (): void => {
    car.input.steer = 0;
    car.input.throttle = 0;
    car.input.brake = 0;
    wants = false;
    fresh = true;
    steer = 0;
    stuck = 0;
    reverse = 0;
    attempts = 0;
    flipped = 0;
    lost = 0;
    idle = 0;
    speedBefore = 0;
    rolling = -1;
    slip = Slip.None;
    if (novice) frozen = 0;
  };

  const crowded = (reach: number): boolean => {
    for (let i = 0; i < rivals.length; i++) {
      const r = rivals[i] as Rival;
      if (r.car !== car && Math.abs(r.car.position.x - car.position.x) < reach && Math.abs(r.car.position.z - car.position.z) < reach) return true;
    }
    return false;
  };

  /** Something went wrong here: take more care next time round. */
  const incident = (s: number, factor = 0.92): void => {
    if (sinceIncident < 1.5 || travelled - launchAt < 4 || crowded(0.8)) return;
    sinceIncident = 0;
    // Lost under braking: slower at the same spot would mean braking harder still, and losing it again.
    if (car.input.brake > 0.3 && car.forwardSpeed > 3) profile.brakeEarlier(s);
    else profile.ease(s, factor);
  };

  /** Throttle lifts the nose and brake drops it: match the ground the car will come down on. */
  const fly = (): void => {
    const q = car.rotation;
    const fx = 2 * (q.x * q.z + q.w * q.y);
    const fy = 2 * (q.y * q.z - q.w * q.x);
    const fz = 1 - 2 * (q.x * q.x + q.y * q.y);
    const { x, y, z } = car.position;
    const v = car.velocity;
    const flat = Math.hypot(v.x, v.z);
    const pitch = Math.asin(clamp(fy, -1, 1));
    const rising = car.angularVelocity.z * fx - car.angularVelocity.x * fz;
    let want = 0;
    if (flat > 0.5) {
      const dx = v.x / flat;
      const dz = v.z / flat;
      const lx = x + v.x * 0.18;
      const lz = z + v.z * 0.18;
      const slope = Math.atan((ground.heightAt(lx + dx * 0.15, lz + dz * 0.15) - ground.heightAt(lx - dx * 0.15, lz - dz * 0.15)) / 0.3);
      want = v.y < 0 ? clamp(slope, -0.45, 0.3) : clamp(Math.atan2(v.y, flat) * 0.5, -0.1, 0.25);
    }
    const error = (pitch - want) * 3 + rising * 0.5;
    const touching = v.y < 0 && y - ground.heightAt(x, z) - cgHeight < 0.06;
    // Off the pedals just before landing, so the wheels do not hit the ground locked.
    car.input.throttle = touching ? 0.3 : error < -0.15 ? clamp01(-error) : 0;
    car.input.brake = !touching && error > 0.15 ? clamp01(error) : 0;
    const course = flat > 1 ? wrapAngle(Math.atan2(v.x, v.z) - car.yaw) : 0;
    car.input.steer = steer = clamp(-course * 1.5, -0.35, 0.35);
  };

  const makeSlips = (): void => {
    if (travelled >= nextSlip) {
      nextSlip = travelled + rng.range(9, 28);
      if (rng.next() < carefree) {
        slip = rng.int(Slip.LateBraking, Slip.Lift);
        slipUntil = travelled + (slip === Slip.Lift ? 1.4 : 3);
      }
    }
    // It is over when the car all but stands still, too: with half the throttle it might never get to the end of it.
    if (travelled >= slipUntil || car.speed < 1) slip = Slip.None;
  };

  /** Looks away as a corner comes, never with somebody alongside to run into. Alone, on a lap for the board, a driver takes care. */
  const lapses = (v: number): boolean => {
    if (rivals.length < 2) return false;
    if (nextLapse < 0) nextLapse = travelled + every * rng.range(novice ? 0 : 0.15, 1.6);
    if (travelled < nextLapse || road.turnIn <= 0 || road.turnIn > 1 || v < (novice ? 1.6 : 2.5) || (!novice && crowded(1.6))) return false;
    nextLapse = travelled + every * rng.range(0.4, 1.6);
    frozen = rng.range(0.6, 1.1);
    // A car that comes towards its driver has left and right swapped: every beginner steers away from the corner.
    if (novice) {
      muddled = rng.next() < 0.6 ? -road.turn : 0;
      frozen += 0.4;
      helpless = rng.next() < 0.7 ? v * 0.55 : 0;
    }
    return true;
  };

  const lookForCorner = (s: number): void => {
    road.turnIn = Infinity;
    road.turn = 0;
    for (let d = 0; d <= 6; d += 0.6) {
      const k = racing.curvatureAt(s + d);
      if (Math.abs(k) > 0.3) {
        road.turn = Math.sign(k);
        road.turnIn = d;
        return;
      }
    }
  };

  const update = (dt: number, now: AiSituation): void => {
    const delta = Number.isNaN(prevS) ? 0 : signed(now.s - prevS);
    prevS = now.s;
    travelled += delta;
    traffic.follow(now, delta);
    if (now.held) {
      const enough = pit.held(now);
      rest();
      // A blip on the throttle tells the mechanic to close the tank.
      if (enough) car.input.throttle = 1;
      return;
    }
    const lineNow = racing.offsetAt(now.s) * lineShare;
    if (fresh) {
      fresh = false;
      launchOffset = now.offset;
      launchAt = travelled;
      shift = now.offset - lineNow;
      mark = travelled;
    }
    sinceIncident += dt;
    if (frozen > 0) {
      frozen -= dt;
      if (car.speed < helpless) wants = true;
      // Ends up at the edge and no longer knows which way is on.
      if (frozen <= 0 && helpless > 0 && Math.abs(now.offset) > here.half * 0.55) wants = true;
      // Nothing to learn from: next lap the corner is as easy as ever.
      sinceIncident = -1;
      // The finger stays on the trigger and the wheel springs back to the middle: straight on.
      car.input.brake = 0;
      car.input.throttle = novice ? 1 : style.throttle;
      car.input.steer = steer = muddled;
      return;
    }
    // Cars still waiting to be called off the line well after our own release: a staggered start.
    if (!launched) {
      sinceRelease += dt;
      if (sinceRelease > 0.6) {
        launched = true;
        for (let i = 0; i < rivals.length; i++) {
          const r = rivals[i] as Rival;
          if (ownClock && r.car !== car && r.car.held) road.qualifying = true;
        }
      }
    }

    if (car.upright < 0.35) {
      // Rolling it is the dearest mistake there is: clearly slower here from now on.
      if (flipped === 0) incident(now.s, 0.86);
      flipped += dt;
      car.input.throttle = 0;
      car.input.brake = 0;
      car.input.steer = 0;
      if (flipped > 1.2) wants = true;
      return;
    }
    flipped = 0;
    if (car.airTime > 0.08) {
      airGrace = 0.5;
      speedBefore = 0;
      fly();
      return;
    }
    airGrace = Math.max(0, airGrace - dt);

    const input = car.input;
    const v = car.forwardSpeed;
    const speed = car.speed;
    const yaw = car.yaw;
    center.at(now.s, here);
    const half = here.half;

    if (reverse > 0) {
      reverse -= dt;
      center.at(now.s + 1.2, ahead);
      const error = wrapAngle(Math.atan2(ahead.x - car.position.x, ahead.z - car.position.z) - yaw);
      // Backing up, the wheel works the other way round.
      input.steer = steer = clamp(error * 2.5, -1, 1);
      input.throttle = 0;
      input.brake = 1;
      return;
    }
    stuck = speed < 0.35 && input.throttle > 0.25 ? stuck + dt : speed > 0.8 ? 0 : stuck;
    if (stuck > 0.6) {
      stuck = 0;
      reverse = 1.1;
      attempts++;
      incident(now.s);
      // A novice does not think of backing out.
      if (attempts > (novice ? 0 : 3)) wants = true;
    }
    if (travelled - mark > 1.2) {
      mark = travelled;
      idle = 0;
      attempts = 0;
    } else if (!(pit.pitting && Math.abs(pit.toBox) < 1.5)) idle += dt;
    if (idle > (novice ? 3 : 6)) wants = true;

    const lane = track.pit.laneOffset(now.s);
    const onLane = lane !== 0 && now.offset * track.pit.side > 0 && Math.abs(now.offset - lane) < 1.3;
    // On the wrong side of the edging: call for the marshal instead of scraping along it.
    lost = Math.abs(now.offset) > half + 0.1 && !onLane ? lost + dt : 0;
    if (lost > 2.5) wants = true;

    // Where to be across the track and how fast at most.
    makeSlips();
    plan.offset = lerp(launchOffset, lineNow, smoothstep(0.3, 6, travelled - launchAt));
    plan.cap = style.top;
    plan.push = 1;
    if (slip === Slip.RunWide) {
      const k = racing.curvatureAt(now.s + 0.8);
      if (Math.abs(k) > 0.2) plan.offset -= Math.sign(k) * 0.35;
    }
    pit.update(dt, now, travelled, plan);
    if (!pit.busy) {
      road.half = half;
      road.tx = here.tx;
      road.tz = here.tz;
      lookForCorner(now.s);
      traffic.apply(now, v, road, plan);
      if (airGrace === 0 && lapses(v)) return;
    }
    const rate = (pit.busy ? 3 : 1.8) * dt;
    shift += clamp(plan.offset - lineNow - shift, -rate, rate);

    // Steering: aim at a point ahead, and trim with the yaw rate.
    const look = pit.busy ? 0.65 : clamp(0.4 + v * 0.15, 0.55, 2.4);
    center.at(now.s + look, ahead);
    const edge = Math.max(0.1, half - hull.halfWidth - 0.03);
    // In the pit lane the plan is followed as it is; on track the racing line carries it forward.
    // Over a jump the car goes where it was pointed at the lip, so square up before it.
    let at = now.s + look;
    for (let i = 0; i < jumps.length; i++) {
      const j = jumps[i];
      if (!j?.square) continue;
      const to = signed(j.lip - now.s);
      if (to < SQUARE_UP && to > -j.flight) at = j.lip - SQUARE_UP;
    }
    const off = pit.busy ? lineNow + shift : clamp(racing.offsetAt(at) * lineShare + shift, -edge, edge);
    const dx = ahead.x + ahead.tz * off - car.position.x;
    const dz = ahead.z - ahead.tx * off - car.position.z;
    const alpha = wrapAngle(Math.atan2(dx, dz) - yaw);
    const curve = (2 * Math.sin(alpha)) / Math.max(0.45, Math.hypot(dx, dz));
    const angle = Math.atan(wheelbase * curve) * 1.5 + 0.045 * (v * curve - car.angularVelocity.y);
    // The same speed-sensitive lock the steering servo applies.
    const lock = steering.maxAngle / (1 + (0.35 + 0.65 * car.assists.steering) * Math.max(0, speed - 3) * 0.085);
    let wanted = Math.cos(alpha) < -0.1 ? -Math.sign(alpha) : clamp(-angle / lock, -1, 1);
    // Inside wheels in the air: unwind the lock, and steer into the lean when it keeps coming.
    const q = car.rotation;
    const lean = 2 * (q.x * q.y + q.w * q.z);
    const tipping = v > 1.5 ? smoothstep(0.22, 0.5, Math.abs(lean)) : 0;
    if (tipping > 0 && wanted * lean < 0) wanted *= 1 - 1.5 * tipping;
    const hand = style.wheel * dt;
    steer += clamp(wanted - steer, -hand, hand);
    input.steer = steer;

    // Pedals.
    const late = slip === Slip.LateBraking ? 0.5 : 0;
    const from = now.s + 0.1 + Math.max(0, v) * 0.08 - late;
    const planned = profile.at(from);
    const later = profile.at(from + 0.5);
    // A glow engine answers late, so the trigger goes in while the car is still slowing for the apex.
    const early = v > 1.5 ? profile.at(from + v * foresight) : 0;
    let target = Math.min(Math.max(planned, Math.min(early, planned + 1.2)) * (profile.safe(now.s) ? plan.push : 1), plan.cap);
    // How hard the plan is already braking here: asked for up front, or the car trails behind it.
    const slowing = Math.max(0, planned * planned - later * later);
    if (Math.abs(alpha) > 0.9) target = Math.min(target, 2);
    const stray = Math.abs(now.offset - (lineNow + shift));
    if (!pit.busy && stray > 0.6) target *= 0.86;
    let commit = false;
    for (let i = 0; i < jumps.length; i++) {
      const j = jumps[i];
      if (!j || j.min === 0 || pit.busy) continue;
      const to = signed(j.lip - now.s);
      if (to > 2.2 || to < -j.flight) {
        if (rolling === i) rolling = -1;
        continue;
      }
      // Clear a double or crawl through it: half the speed drives the nose into the far ramp.
      const reachable = v >= j.min * 0.9 || v * v + 2 * RUN_UP * to >= j.min * j.min;
      if (rolling === i) target = Math.min(target, 2.2);
      else if (to < 0.1) continue;
      else if (!reachable) rolling = i;
      else if (v < j.min * 1.08) commit = true;
    }

    // Sideways the car is faster than its nose suggests: judge the real speed and breathe off the power.
    const slide = speed > 2 ? smoothstep(0.2, 0.6, Math.acos(clamp(v / speed, -1, 1))) : 0;
    const error = target - (v > 0 ? lerp(v, speed, slide) : v);
    let throttle = 0;
    let brake = 0;
    if (target <= 0.05) brake = v > 0.4 ? clamp(v * 0.5, 0, 0.7) : 0;
    else if (error < 0.15 && slowing > 1.5 && v > 0.6) brake = clamp(slowing / stopping - error * 0.6, 0, 0.92);
    else if (error > -0.2) throttle = clamp01(0.2 + v * 0.014 + error * 0.85);
    else if (v > 0.6) brake = clamp((-error - 0.2) * 0.7, 0, 0.92);
    if (v < 0.8 && target > 0.5) {
      brake = 0;
      throttle = Math.max(throttle, 0.32);
    }
    if (commit) {
      throttle = 1;
      brake = 0;
    }
    // Trail off the brake into the corner and feed the power out of it.
    brake *= 1 - 0.4 * Math.abs(steer);
    if (Math.abs(steer) > 0.7 && v > 3.5) throttle *= 0.75;
    const motor = car.powertrain.state;
    if (motor.temperature > motor.warnTemperature - 4) throttle *= 0.75;
    if (motor.temperature > motor.warnTemperature + 5) throttle *= 0.75;
    if (slip === Slip.Lift) throttle *= 0.35;
    throttle *= (1 - 0.8 * tipping) * (1 - (rearDrive ? 0.9 : 0.5) * slide);
    input.throttle = Math.min(throttle, habit === 'starter' && travelled < GETAWAY ? 1 : style.throttle);
    input.brake = brake;

    // Hitting something or running wide teaches this driver to slow down there.
    sample += dt;
    if (sample >= 0.1) {
      sample = 0;
      if (speedBefore - speed > 2.2 && brake < 0.4 && airGrace === 0) incident(now.s);
      speedBefore = speed;
    }
    if (!pit.busy && airGrace === 0 && ((v > 2.2 && stray > 0.75) || Math.abs(now.offset) > half + 0.2)) incident(now.s);
  };

  return {
    get wantsReset() {
      return wants;
    },
    get pitting() {
      return pit.pitting;
    },
    update,
    feelGrip: profile.feelGrip,
  };
};
