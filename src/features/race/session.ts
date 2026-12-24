import type { EventBus } from '@/shared';
import { createRng, wrap } from '@/shared';
import type { AiDriver, AiSituation, Rival } from '@/features/ai-drivers';
import { createAiDriver } from '@/features/ai-drivers';
import { buildCar, carById } from '@/features/cars';
import type { PitStop } from '@/features/pit-stop';
import { createPitStop, PIT_SPEED } from '@/features/pit-stop';
import type { LinePoint, Projection, Track } from '@/features/tracks';
import { buildTrack, trackById } from '@/features/tracks';
import { collideVehicles } from '@/features/vehicle-dynamics';
import type { Competitor, ResultRow, Session, SessionConfig, SessionPhase } from './types';
import { CarContact, CarFinished, CarReset, CountdownTick, GatePassed, LapCompleted, PitService, SessionFinished } from './types';

const COUNTDOWN = 3.8;
export const RESET_SECONDS = 1.4;
/** How long the rest may keep racing once the player is home. */
const WAIT_FOR_FIELD = 25;

/** The driver behind the player's car: reads the devices and writes the car's input each step. */
export type PlayerControl = (car: Competitor['car']) => void;

type Racer = { -readonly [K in keyof Competitor]: Competitor[K] } & {
  gate: number;
  readonly stop: PitStop;
  readonly ai: AiDriver;
  readonly now: AiSituation;
  against: number;
  missedFor: number;
  /** Signed distance to the next gate on the previous step. */
  gateGap: number;
};

export const createSession = (config: SessionConfig, bus: EventBus, control: PlayerControl | null, prebuilt?: Track): Session => {
  const track = prebuilt ?? buildTrack(trackById(config.trackId));
  const { center, checkpoints } = track;
  const length = center.length;
  const gates = checkpoints.length;
  const spacing = length / gates;
  const rng = createRng(config.seed);
  const endless = config.laps === 0;
  const solo = config.mode === 'practice' || config.mode === 'trial' || config.mode === 'tutorial';
  const p: Projection = { s: 0, offset: 0, distance: 0 };
  const line: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };

  let phase: SessionPhase = 'grid';
  let countdown = solo ? 0.6 : COUNTDOWN;
  let time = 0;
  let playerDone = 0;
  let finishers = 0;
  let final: ResultRow[] | null = null;

  const signed = (a: number): number => a - length * Math.round(a / length);

  const cars = config.entries.map((e) => buildCar(carById(e.carId), e.power, e.setup, track.ground, track.barriers));
  const rivals: Rival[] = [];
  const racers: Racer[] = config.entries.map((entry, index) => {
    const car = cars[index];
    const slot = track.grid[index];
    if (!car || !slot) throw new Error('more entries than grid slots');
    car.place(slot.x, slot.z, slot.yaw);
    car.powertrain.startWarm();
    car.held = true;
    center.project(slot.x, slot.z, p);
    const isPlayer = entry.driver === 'player';
    car.assists.steering = isPlayer ? config.assists.steering : 0.6;
    car.assists.stability = isPlayer ? config.assists.stability : 0.6;
    const stop = createPitStop(track.pit, index, length);
    return {
      index,
      entry,
      spec: carById(entry.carId),
      car,
      s: p.s,
      offset: p.offset,
      lap: 0,
      lapTime: null,
      lastLap: null,
      bestLap: null,
      lapTimes: [],
      progress: signed(p.s - track.startS),
      place: index + 1,
      finished: false,
      finishTime: null,
      wrongWay: false,
      missedGate: false,
      offTrack: false,
      resetting: 0,
      resets: 0,
      pit: stop.status,
      gate: 0,
      stop,
      ai: createAiDriver({
        track,
        car,
        difficulty: config.difficulty,
        skill: entry.skill,
        rng: createRng(rng.int(1, 1e9)),
        box: index,
        // Filled below, once every car exists.
        rivals: rivals as readonly Rival[],
      }),
      now: { s: p.s, offset: p.offset, remaining: Infinity, held: true, pitServed: false },
      against: 0,
      missedFor: 0,
      gateGap: signed(track.startS - p.s),
    };
  });
  rivals.push(...racers);
  const order = [...racers];

  const session: Session = {
    config,
    track,
    competitors: racers,
    player: racers.find((r) => r.entry.driver === 'player') ?? null,
    get phase() {
      return phase;
    },
    get countdown() {
      return countdown;
    },
    get time() {
      return time;
    },
    step: (dt) => step(dt),
    requestReset: (index) => {
      const r = racers[index];
      if (r && r.resetting === 0 && phase === 'racing' && !r.pit.servicing) beginReset(r);
    },
    results: () => final ?? classify(),
  };

  for (const r of racers)
    r.car.onContact = (kind, speed, point) => bus.emit(CarContact, { session, index: r.index, kind, speed, point });

  const beginReset = (r: Racer): void => {
    r.resetting = RESET_SECONDS;
    r.resets++;
    bus.emit(CarReset, { session, index: r.index });
  };

  /** Sets the car down on the line where it last had valid progress, clear of other cars. */
  const putBack = (r: Racer): void => {
    let s = wrap(track.startS + r.progress, length);
    // Jumps need a run-up, so go back to before the take-off.
    for (const j of track.jumps) {
      const past = signed(s - j.takeoff);
      if (past > -2.2 && past < wrap(j.landing - j.takeoff, length) + 0.8) s = wrap(j.takeoff - 3, length);
    }
    for (let tries = 0; tries < 8; tries++) {
      center.at(s, line);
      if (racers.every((o) => o === r || Math.hypot(o.car.position.x - line.x, o.car.position.z - line.z) > 0.7)) break;
      s = wrap(s - 0.8, length);
    }
    r.car.place(line.x, line.z, Math.atan2(line.tx, line.tz));
    if (!r.car.powertrain.state.running) r.car.powertrain.startWarm();
    r.s = s;
    r.offset = 0;
    r.gateGap = signed((checkpoints[r.gate] ?? 0) - s);
    r.missedGate = false;
    r.missedFor = 0;
    r.against = 0;
    r.wrongWay = false;
  };

  const passGate = (r: Racer): void => {
    const gate = r.gate;
    r.gate = (gate + 1) % gates;
    bus.emit(GatePassed, { session, index: r.index, gate });
    if (gate !== 0) return;
    if (r.lapTime === null) {
      // First crossing after the start: the clock already runs in a race.
      r.lapTime = solo ? 0 : time;
      return;
    }
    r.lap++;
    const t = r.lapTime;
    r.lapTimes.push(t);
    r.lastLap = t;
    const best = r.bestLap === null || t < r.bestLap;
    if (best) r.bestLap = t;
    r.lapTime = 0;
    bus.emit(LapCompleted, { session, index: r.index, lap: r.lap, time: t, best });
    if (!endless && r.lap >= config.laps && !r.finished) {
      r.finished = true;
      r.finishTime = time;
      r.place = ++finishers;
      bus.emit(CarFinished, { session, index: r.index, place: r.place });
    }
  };

  const track1 = (r: Racer, dt: number): void => {
    const { car } = r;
    const { x, z } = car.position;
    center.project(x, z, p, r.s);
    // Far from where we were: look at the whole track, the car may have cut across.
    if (p.distance > 2.6) center.project(x, z, p);
    r.s = p.s;
    r.offset = p.offset;
    center.at(p.s, line);
    const width = line.half + (r.pit.inLane ? 2.2 : 0.35);
    r.offTrack = Math.abs(p.offset) > width;

    const gap = signed((checkpoints[r.gate] ?? 0) - p.s);
    // A gate counts when the car rolls over it on the track, not when it appears beyond it.
    if (gap <= 0 && r.gateGap > 0 && r.gateGap - gap < 1.5 && Math.abs(p.offset) < line.half + 2.4) {
      passGate(r);
      r.gateGap = signed((checkpoints[r.gate] ?? 0) - p.s);
    } else r.gateGap = gap;
    r.missedGate = r.gateGap < -0.3 || r.gateGap > spacing + 6;
    const previous = (r.gate + gates - 1) % gates;
    const started = r.lapTime !== null;
    const base = !started ? 0 : r.lap * length + previous * spacing;
    r.progress = !started ? Math.min(0, -r.gateGap) : base + (r.missedGate ? 0 : Math.max(0, spacing - r.gateGap));

    const v = car.velocity.x * line.tx + car.velocity.z * line.tz;
    r.against = v < -0.8 && !r.pit.inLane ? r.against + dt : v > 0.3 ? 0 : r.against;
    r.wrongWay = r.against > 0.9;
    r.missedFor = r.missedGate ? r.missedFor + dt : 0;
    if (r.missedFor > 5 && r.resetting === 0) beginReset(r);
  };

  const rank = (): void => {
    order.sort((a, b) => {
      if (a.finished || b.finished) return (a.finished ? a.place : 99) - (b.finished ? b.place : 99);
      return b.progress - a.progress;
    });
    for (let i = 0; i < order.length; i++) (order[i] as Racer).place = i + 1;
  };

  const classify = (): ResultRow[] =>
    [...racers]
      .sort((a, b) => a.place - b.place)
      .map((r) => ({
        index: r.index,
        name: r.entry.name,
        isPlayer: r.entry.driver === 'player',
        place: r.place,
        time: r.finishTime,
        laps: r.lap,
        bestLap: r.bestLap,
        stops: r.pit.stops,
      }));

  const step = (dt: number): void => {
    if (phase === 'grid') phase = 'countdown';
    if (phase === 'countdown') {
      const before = Math.ceil(countdown);
      countdown = Math.max(0, countdown - dt);
      const now = Math.ceil(countdown);
      if (now !== before && now <= 3 && !solo) bus.emit(CountdownTick, { session, seconds: now });
      if (countdown === 0) {
        phase = 'racing';
        for (const r of racers) r.car.held = false;
      }
    }
    const live = phase === 'racing' || phase === 'finished';
    if (live) time += dt;

    for (const r of racers) {
      const { car, now } = r;
      if (live && r.lapTime !== null && !r.finished) r.lapTime += dt;
      const asAi = r.entry.driver === 'ai' || r.finished;
      if (asAi) {
        now.s = r.s;
        now.offset = r.offset;
        now.remaining = endless ? Infinity : Math.max(0, config.laps * length - r.progress);
        now.held = car.held;
        now.pitServed = r.pit.stops > 0;
        r.ai.update(dt, now);
        if (r.finished) car.input.throttle = Math.min(car.input.throttle, 0.4);
        if (live && r.ai.wantsReset && r.resetting === 0) beginReset(r);
      } else if (control) control(car);

      if (r.resetting > 0) {
        car.input.throttle = 0;
        car.input.brake = 1;
        r.resetting = Math.max(0, r.resetting - dt);
        if (r.resetting === 0) putBack(r);
      }
      // The lane limiter works for everyone.
      if (r.pit.inLane && car.speed > PIT_SPEED) {
        car.input.throttle = 0;
        car.input.brake = Math.max(car.input.brake, Math.min(1, (car.speed - PIT_SPEED) * 0.8));
      }
      if (r.pit.servicing) car.held = true;
      car.step(dt);
    }
    collideVehicles(cars);
    if (!live) return;

    for (const r of racers) {
      track1(r, dt);
      if (r.resetting > 0 || r.finished) continue;
      const event = r.stop.step(dt, r.s, r.offset, line.half, r.car.speed, r.car.powertrain);
      if (event) {
        if (event === 'done') r.car.held = false;
        bus.emit(PitService, { session, index: r.index, state: event });
      }
    }
    rank();
    if (phase === 'racing' && !endless) {
      const player = session.player;
      if (player ? player.finished : racers.every((r) => r.finished)) playerDone += dt;
      if (playerDone > 0 && (racers.every((r) => r.finished) || playerDone > WAIT_FOR_FIELD)) {
        phase = 'finished';
        final = classify();
        bus.emit(SessionFinished, { session, results: final });
      }
    }
  };
  return session;
};
