import type { EventBus } from '@/shared';
import { set3 } from '@/shared';
import { buildCar, carById } from '@/features/cars';
import { createPitStop } from '@/features/pit-stop';
import type { Projection, Track } from '@/features/tracks';
import { buildTrack, trackById } from '@/features/tracks';
import type { VehicleBody } from '@/features/vehicle-dynamics';
import type { PlayerControl } from './session';
import type { Competitor, CrawlFault, CrawlRun, Marker, ResultRow, Session, SessionConfig, SessionPhase } from './types';
import { CarContact, CarFinished, CarReset, CountdownTick, CrawlJudged, GatePassed, SessionFinished, StartTone } from './types';

// One car on a boulder course, against the judge. Rules in docs/RC-RACING.md: through the gates in order, and every point is a bad one.

/** What the judge writes down for each fault. */
export const CRAWL_POINTS: Readonly<Record<CrawlFault['kind'], number>> = { reverse: 1, marker: 10, rollover: 5, hand: 10, boundary: 10, unreached: 10 };
/** Time to look at the first rocks. */
const SETTLE = 1;
const COUNT = 3;
/** A car that lies like this for so long is not going to get up by itself. */
const FALLEN = 0.25;
const HELP_AFTER = 1.6;
/** A hand puts the car back this quickly, s. */
const HAND = 2.2;
/** Backwards by the trigger, faster than this, m/s. Rolling back a little while the tyres look for grip is free. */
const BACKWARDS = 0.06;

/** The middle of the car this far over the edging is off the course, m. */
const OVER = 0.04;

type Crawler = { -readonly [K in keyof Competitor]: Competitor[K] };
type Post = { -readonly [K in keyof Marker]: Marker[K] };

/** Whether a point on the ground lies under the car: under one of its wheels, or under the body between them. */
export const covers = (car: VehicleBody, x: number, z: number): boolean => {
  const { hull, trackFront, wheelbase, weightFront, wheelRadiusFront: r } = car.params;
  const [sn, cs] = [Math.sin(car.yaw), Math.cos(car.yaw)];
  const dx = x - car.position.x;
  const dz = z - car.position.z;
  const along = dx * sn + dz * cs;
  const across = Math.abs(dx * cs - dz * sn);
  const tyre = r * 0.46;
  const front = Math.abs(along - wheelbase * (1 - weightFront)) < r;
  const rear = Math.abs(along + wheelbase * weightFront) < r;
  if ((front || rear) && Math.abs(across - trackFront / 2) < tyre) return true;
  return across < hull.halfWidth && Math.abs(along) < hull.halfLength;
};

export const createCrawlSession = (config: SessionConfig, bus: EventBus, control: PlayerControl | null, prebuilt?: Track): Session => {
  const track = prebuilt ?? buildTrack(trackById(config.trackId));
  const { course, center } = track;
  const entry = config.entries[0];
  if (!course || !entry || config.limit.kind !== 'time') throw new Error('crawling takes one car, a boulder course and a clock');
  const { gates, route } = course;
  const seconds = config.limit.seconds;
  const at: Projection = { s: 0, offset: 0, distance: 0 };

  let phase: SessionPhase = 'grid';
  let countdown = SETTLE + COUNT;
  let time = 0;
  let final: ResultRow[] | null = null;
  let backing = false;
  let fallen = 0;
  let counted = false;
  /** Which side of the next gate the car was on. */
  let before = -1;

  const car = buildCar(carById(entry.carId), entry.power, entry.setup, track.ground, track.barriers, 0);
  /** On the way through, just behind a gate, or at the start. */
  const putAt = (gate: number): void => {
    const from = gate < 0 ? null : gates[gate];
    const i = from ? route.findIndex((p) => Math.hypot(p.x - from.x, p.z - from.z) < 0.03) : 0;
    const [a, b] = [route[Math.max(0, i)], route[Math.min(route.length - 1, Math.max(0, i) + 5)]];
    if (!a || !b) return;
    car.place(a.x, a.z, i >= route.length - 5 && from ? from.yaw : Math.atan2(b.x - a.x, b.z - a.z));
  };
  putAt(-1);
  car.powertrain.start();
  car.held = true;
  // Nothing helps on the rocks: what steadies a car at speed only fights the ground here.
  Object.assign(car.assists, { steering: 0, stability: 0 });
  center.project(car.position.x, car.position.z, at);
  const me: Crawler = {
    index: 0, entry, spec: carById(entry.carId), car, s: at.s, offset: at.offset, lap: 0, lapTime: null, lastLap: null, bestLap: null, lapTimes: [], lapNotes: [],
    progress: 0, place: 1, finished: false, finishTime: null, clock: null, penalty: 0, lastLapCalled: false, wrongWay: false, missedGate: false, offTrack: false,
    resetting: 0, waited: 0, carried: false, out: null, resets: 0, tire: entry.setup.tire, fitting: null, pit: createPitStop(track.pit, 0, center.length).status,
  };

  const markers = gates.flatMap((g, gate) => [1, -1].map((side): Post => ({ gate, x: g.x + Math.cos(g.yaw) * g.half * side, z: g.z - Math.sin(g.yaw) * g.half * side, hitAt: null, away: 0 })));
  const cleared: number[] = [];
  const faults: CrawlFault[] = [];
  let points = 0;
  const run: CrawlRun = {
    gates: gates.length,
    cleared,
    faults,
    markers,
    get points() {
      return points;
    },
    get left() {
      return Math.max(0, seconds - time);
    },
  };

  const blame = (kind: CrawlFault['kind']): void => {
    const fault = { kind, points: CRAWL_POINTS[kind], at: time };
    faults.push(fault);
    points += fault.points;
    bus.emit(CrawlJudged, { session, index: 0, fault });
  };
  const classify = (): ResultRow[] => [{ index: 0, name: entry.name, isPlayer: entry.driver === 'player', place: 1, time: me.finishTime, laps: 0, bestLap: null, stops: 0, penalty: 0, lapLog: [] }];
  const end = (): void => {
    phase = 'finished';
    final = classify();
    bus.emit(SessionFinished, { session, results: final });
  };
  /** Somebody carries the car back to its last gate, asked or because it has left the course. */
  const callHand = (why: 'hand' | 'boundary' = 'hand'): void => {
    if (phase !== 'racing' || me.resetting > 0 || me.finished) return;
    blame(why);
    me.resetting = HAND;
    me.resets++;
    let post = 0;
    track.marshals.forEach((m, i) => {
      const best = track.marshals[post];
      if (best && Math.hypot(m.x - car.position.x, m.z - car.position.z) < Math.hypot(best.x - car.position.x, best.z - car.position.z)) post = i;
    });
    bus.emit(CarReset, { session, index: 0, post, seconds: HAND });
  };

  const judge = (dt: number): void => {
    const { x, z } = car.position;
    center.project(x, z, at, me.s);
    me.s = at.s;
    me.offset = at.offset;
    if (Math.abs(at.offset) > track.def.width / 2 + OVER) {
      callHand('boundary');
      return;
    }
    // The trigger says backwards and the car goes there. Forwards again ends it, and the next time counts anew.
    if (car.input.brake > 0.05 && car.forwardSpeed < -BACKWARDS) {
      if (!backing) blame('reverse');
      backing = true;
    } else if (car.input.throttle > 0.05 && car.forwardSpeed > BACKWARDS) backing = false;
    for (const m of markers) {
      if (m.hitAt !== null || Math.abs(m.x - x) > 0.4 || Math.abs(m.z - z) > 0.4 || !covers(car, m.x, m.z)) continue;
      m.hitAt = time;
      m.away = Math.atan2(car.velocity.x, car.velocity.z);
      blame('marker');
    }
    if (car.upright < FALLEN) {
      if (!counted) blame('rollover');
      counted = true;
      fallen += dt;
      if (fallen > HELP_AFTER) callHand();
    } else if (car.upright > 0.6) {
      fallen = 0;
      counted = false;
    }
    const g = gates[cleared.length];
    if (!g) return;
    const dx = x - g.x;
    const dz = z - g.z;
    const along = dx * Math.sin(g.yaw) + dz * Math.cos(g.yaw);
    const across = dx * Math.cos(g.yaw) - dz * Math.sin(g.yaw);
    if (before < 0 && along >= 0 && Math.abs(across) < g.half) {
      const gate = cleared.length;
      cleared.push(time);
      me.progress = cleared.length;
      const next = gates[cleared.length];
      before = next ? (x - next.x) * Math.sin(next.yaw) + (z - next.z) * Math.cos(next.yaw) : 0;
      bus.emit(GatePassed, { session, index: 0, gate: gate + 1 });
      if (next) return;
      me.finished = true;
      me.finishTime = time;
      bus.emit(CarFinished, { session, index: 0, place: 1 });
    } else before = along;
  };

  const step = (dt: number): void => {
    if (phase === 'finished') {
      Object.assign(car.input, { throttle: 0, brake: 0, steer: 0 });
      car.step(dt);
      return;
    }
    if (phase === 'grid') phase = 'countdown';
    if (phase === 'countdown') {
      const tick = Math.ceil(countdown);
      countdown = Math.max(0, countdown - dt);
      if (Math.ceil(countdown) !== tick && countdown > 0) bus.emit(CountdownTick, { session, seconds: Math.ceil(countdown) });
      if (countdown === 0) {
        phase = 'racing';
        car.held = false;
        bus.emit(StartTone, { session });
      }
    } else {
      time += dt;
      me.clock = time;
    }
    if (me.resetting > 0) {
      me.resetting -= dt;
      Object.assign(car.input, { throttle: 0, brake: 0, steer: 0 });
      if (me.resetting <= 0) {
        me.resetting = 0;
        fallen = 0;
        counted = false;
        backing = false;
        putAt(cleared.length - 1);
        const g = gates[cleared.length];
        if (g) before = (car.position.x - g.x) * Math.sin(g.yaw) + (car.position.z - g.z) * Math.cos(g.yaw);
      }
    } else if (control) control(car, entry.driver === 'guest' ? 'guest' : 'player');
    car.step(dt);
    if (phase !== 'racing') return;
    if (me.resetting === 0) judge(dt);
    if (me.finished) end();
    else if (time >= seconds) {
      while (cleared.length + faults.filter((f) => f.kind === 'unreached').length < gates.length) blame('unreached');
      end();
    }
  };

  const session: Session = {
    config,
    track,
    crawl: run,
    competitors: [me],
    player: entry.driver === 'player' ? me : null,
    guest: null,
    get phase() {
      return phase;
    },
    get countdown() {
      return countdown;
    },
    get time() {
      return time;
    },
    wetness: 0,
    rain: 0,
    weatherAt: () => ({ wetness: 0, rain: 0 }),
    remaining: () => run.left,
    gap: () => null,
    chase: () => null,
    lappedBy: () => null,
    closesIn: null,
    startsIn: () => 0,
    step,
    requestReset: () => callHand(),
    lift: () => false,
    carry: () => undefined,
    spotOf: () => undefined,
    setDown: () => undefined,
    trip: () => set3(car.velocity, 0, car.velocity.y, 0),
    results: () => final ?? classify(),
  };
  car.onContact = (kind, speed, point) => bus.emit(CarContact, { session, index: 0, kind, speed, point });
  return session;
};
