import type { EventBus, Rng } from '@/shared';
import { clamp, createRng, set3 } from '@/shared';
import type { CarSetup } from '@/features/cars';
import { buildCar, carById } from '@/features/cars';
import { createPitStop } from '@/features/pit-stop';
import type { PowerType } from '@/features/powertrain';
import type { LinePoint, Projection, Track } from '@/features/tracks';
import { buildTrack, trackById } from '@/features/tracks';
import type { VehicleBody } from '@/features/vehicle-dynamics';
import { collideVehicles } from '@/features/vehicle-dynamics';
import type { PlayerControl } from './session';
import type { Competitor, DragPass, EntryConfig, Lane, ResultRow, Session, SessionConfig, SessionPhase } from './types';
import { CarContact, CarFinished, SessionFinished, TreeLight } from './types';

// One pass down a drag strip, for two cars. Rules in docs/RC-RACING.md: a tree with three amber lights half a second apart,
// red for whoever leaves early, and a head start for the slower car, so that any two cars can meet.

/** Seconds before the green light at which each amber comes on. */
export const LANE_LIGHTS = [1.5, 1, 0.5] as const;
const SIGNALS = [...LANE_LIGHTS, 0] as const;
/** For the cars to settle and the engines to catch before the first light. */
const STAGING = 2.2;
/** How far a car rolls out of the light beam at the start line before the clock starts, m. */
const ROLL_OUT = 0.1;
/** Sixty feet at a tenth of the size, m. */
const EARLY = 1.829;
/** Whoever has not arrived this long after the last green light is not going to. */
const PATIENCE = 14;
/** The pass is over this long after both cars are home, or after the first when the other is nowhere near. */
const ROLL_ON = 0.4;
const LEFT_BEHIND = 5;
const DT = 1 / 240;

/** Steering that holds a car in its lane. Offsets and the drift across the strip are positive to the left, steering is to the right. */
const holdLane = (car: VehicleBody, offset: number, lane: number, line: Readonly<LinePoint>): number => {
  const drift = car.velocity.x * line.tz - car.velocity.z * line.tx;
  return clamp((offset - lane) * 0.5 + drift * 0.35, -0.6, 0.6);
};

export interface Ideal {
  readonly elapsed: number;
  readonly speed: number;
  /** From the trigger to leaving the beam. */
  readonly rollOut: number;
}
const known = new Map<string, Ideal>();

/** What a car can do down a strip when it is driven without a mistake, worked out by driving it. */
export const idealPass = (track: Track, carId: string, power: PowerType, setup: CarSetup): Ideal => {
  const key = JSON.stringify([track.def.id, carId, power, setup]);
  const before = known.get(key);
  if (before) return before;
  const car = buildCar(carById(carId), power, setup, track.ground, track.barriers, 0);
  const slot = track.grid[0];
  const finish = track.def.strip;
  if (!slot || !finish) throw new Error('not a drag strip');
  car.place(slot.x, slot.z, slot.yaw);
  car.powertrain.start();
  car.held = true;
  car.assists.steering = car.assists.stability = 0.6;
  for (let t = 0; t < STAGING; t += DT) car.step(DT);
  car.held = false;
  const at: Projection = { s: 0, offset: 0, distance: 0 };
  const line: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  let from = 0;
  let left: number | null = null;
  let time = 0;
  track.center.project(slot.x, slot.z, at);
  const beam = at.s + ROLL_OUT;
  const lane = at.offset;
  while (time < PATIENCE) {
    from = at.s;
    car.input.throttle = 1;
    car.input.steer = holdLane(car, at.offset, lane, track.center.at(at.s, line));
    car.step(DT);
    time += DT;
    track.center.project(car.position.x, car.position.z, at, at.s);
    const share = (goal: number): number => time - DT * (1 - (goal - from) / Math.max(1e-6, at.s - from));
    if (left === null && at.s >= beam) left = share(beam);
    if (left !== null && at.s >= beam + finish) {
      const done = { elapsed: share(beam + finish) - left, speed: car.speed, rollOut: left };
      known.set(key, done);
      return done;
    }
  }
  throw new Error(`${carId} never reaches the end of the strip`);
};

/** How often a rival leaves too soon. */
const EAGER = 0.04;
/** How a rival handles the tree and the trigger. */
interface Nerve {
  /** Seconds from the green light to leaving the line. */
  readonly reaction: number;
  /** Full trigger only comes after this long. */
  readonly squeeze: number;
}
const nerveOf = (entry: EntryConfig, level: number, rng: Rng): Nerve => {
  // 0 for a first evening .. 1 for the best of the club.
  const skill = clamp(level + entry.skill * 0.3, 0, 1);
  const spread = 0.14 - skill * 0.065;
  const eager = rng.next() < EAGER;
  return { reaction: eager ? -rng.range(0.005, 0.05) : 0.28 - skill * 0.16 + rng.range(-spread, spread), squeeze: (1 - skill) * rng.range(0.1, 0.5) };
};
const LEVEL = { easy: 0, medium: 0.4, hard: 0.7 } as const;

type Racer = { -readonly [K in keyof Competitor]: Competitor[K] };
type Slip = { -readonly [K in keyof Lane]: Lane[K] };

export const createDragSession = (config: SessionConfig, bus: EventBus, control: PlayerControl | null, prebuilt?: Track): Session => {
  const track = prebuilt ?? buildTrack(trackById(config.trackId));
  const finish = track.def.strip;
  if (!finish || config.entries.length !== 2) throw new Error('a drag race is for two cars on a strip');
  const { center } = track;
  const rng = createRng(config.seed);
  const at: Projection = { s: 0, offset: 0, distance: 0 };
  const line: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  const ideals = config.entries.map((e) => idealPass(track, e.carId, e.power, e.setup));
  const slowest = Math.max(...ideals.map((i) => i.elapsed));

  let phase: SessionPhase = 'grid';
  let countdown = STAGING + LANE_LIGHTS[0];
  let time = 0;
  let since = 0;
  let final: ResultRow[] | null = null;

  const cars = config.entries.map((e) => buildCar(carById(e.carId), e.power, e.setup, track.ground, track.barriers, 0));
  const lanes = ideals.map((ideal): Slip => ({ green: slowest - ideal.elapsed, ideal: ideal.elapsed, reaction: null, early: null, elapsed: null, speed: null, foul: null }));
  const racers = config.entries.map((entry, index): Racer => {
    const car = cars[index];
    const slot = track.grid[index];
    if (!car || !slot) throw new Error('a strip has two lanes');
    car.place(slot.x, slot.z, slot.yaw);
    car.powertrain.start();
    car.held = true;
    const person = entry.driver !== 'ai';
    car.assists.steering = person ? config.assists.steering : 0.6;
    car.assists.stability = person ? config.assists.stability : 0.6;
    car.assists.revs = person && config.assists.stability > 0;
    center.project(slot.x, slot.z, at);
    return {
      index, entry, spec: carById(entry.carId), car, s: at.s, offset: at.offset, lap: 0, lapTime: null, lastLap: null, bestLap: null, lapTimes: [], lapNotes: [],
      progress: 0, place: index + 1, finished: false, finishTime: null, clock: null, penalty: 0, lastLapCalled: false, wrongWay: false, missedGate: false, offTrack: false,
      resetting: 0, waited: 0, carried: false, out: null, resets: 0, tire: entry.setup.tire, fitting: null, pit: createPitStop(track.pit, index, center.length).status,
    };
  });
  /** Where each car waits: the beam is `ROLL_OUT` ahead of it, and it belongs in the lane it stands in. */
  const staged = racers.map((r) => ({ s: r.s, lane: r.offset, moved: 0, at: 0 }));
  const nerves = config.entries.map((e) => nerveOf(e, LEVEL[config.difficulty], rng));

  const clockNow = (): number => (phase === 'grid' || phase === 'countdown' ? -countdown : time);
  const drag: DragPass = {
    lanes: lanes as unknown as readonly [Lane, Lane],
    get clock() {
      return clockNow();
    },
  };

  /** A clean pass beats a foul, home beats on the way, and then the clock decides. */
  const compare = (a: Racer, b: Racer): number => {
    const [x, y] = [lanes[a.index], lanes[b.index]];
    if (!x || !y) return 0;
    if ((x.foul === null) !== (y.foul === null)) return x.foul === null ? -1 : 1;
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
    return b.progress - a.progress;
  };
  const rank = (): void => {
    if (final) return;
    [...racers].sort(compare).forEach((r, i) => {
      r.place = i + 1;
    });
  };
  const classify = (): ResultRow[] =>
    [...racers]
      .sort((a, b) => a.place - b.place)
      .map((r) => ({ index: r.index, name: r.entry.name, isPlayer: r.entry.driver === 'player', place: r.place, time: r.finishTime, laps: 0, bestLap: null, stops: 0, penalty: 0, lapLog: [] }));

  const judge = (r: Racer, dt: number): void => {
    const lane = lanes[r.index];
    const start = staged[r.index];
    if (!lane || !start) return;
    const { car } = r;
    const before = start.moved;
    center.project(car.position.x, car.position.z, at, r.s);
    r.s = at.s;
    r.offset = at.offset;
    start.moved = r.finished ? before : Math.max(before, at.s - start.s);
    r.progress = start.moved;
    const now = clockNow();
    const passed = (goal: number): number | null => (before < goal && start.moved >= goal ? now - dt * (1 - (goal - before) / (start.moved - before)) : null);
    const left = passed(ROLL_OUT);
    if (left !== null) {
      start.at = left;
      lane.reaction = left - lane.green;
      if (lane.reaction < 0) {
        lane.foul = 'red';
        bus.emit(TreeLight, { session, index: r.index, light: 'red' });
      }
    }
    if (r.finished) return;
    const sixty = passed(ROLL_OUT + EARLY);
    if (sixty !== null) lane.early = sixty - start.at;
    // Over the paint between the lanes with half the car: that pass is lost.
    if (lane.foul === null && at.offset * Math.sign(start.lane) < 0) lane.foul = 'lane';
    const done = passed(ROLL_OUT + finish);
    if (done === null) return;
    lane.elapsed = done - start.at;
    lane.speed = car.speed;
    r.finished = true;
    r.finishTime = done;
    rank();
    bus.emit(CarFinished, { session, index: r.index, place: r.place });
  };

  const step = (dt: number): void => {
    if (phase === 'grid') phase = 'countdown';
    if (phase === 'countdown') {
      countdown = Math.max(0, countdown - dt);
      if (countdown === 0) phase = 'racing';
    } else time += dt;
    const now = clockNow();
    for (const r of racers) {
      const { car, entry } = r;
      const lane = lanes[r.index];
      const start = staged[r.index];
      const nerve = nerves[r.index];
      if (!lane || !start || !nerve) continue;
      if (phase === 'racing') r.clock = time;
      // From its first amber light on nothing but the driver's patience holds a car.
      if (car.held && now >= lane.green - LANE_LIGHTS[0]) car.held = false;
      for (const before of SIGNALS) if (now >= lane.green - before && now - dt < lane.green - before) bus.emit(TreeLight, { session, index: r.index, light: before === 0 ? 'green' : 'amber' });
      if (r.finished) {
        car.input.throttle = 0;
        // Held at a standstill, the brake would become reverse.
        car.input.brake = car.speed > 0.4 ? 0.7 : 0;
        car.input.steer = holdLane(car, r.offset, start.lane, center.at(r.s, line));
      } else if (entry.driver !== 'ai' && control) control(car, entry.driver);
      else {
        const held = now - lane.green - nerve.reaction + (ideals[r.index]?.rollOut ?? 0);
        car.input.throttle = held < 0 ? 0 : nerve.squeeze > 0 ? clamp(0.55 + (0.45 * held) / nerve.squeeze, 0, 1) : 1;
        car.input.brake = 0;
        car.input.steer = holdLane(car, r.offset, start.lane, center.at(r.s, line));
      }
      car.step(dt);
    }
    collideVehicles(cars);
    for (const r of racers) judge(r, dt);
    if (phase !== 'racing') return;
    rank();
    if (racers.some((r) => r.finished)) since += dt;
    if (racers.every((r) => r.finished)) since = Math.max(since, LEFT_BEHIND - ROLL_ON);
    if (since > LEFT_BEHIND || time > Math.max(...lanes.map((l) => l.green)) + PATIENCE) {
      phase = 'finished';
      rank();
      final = classify();
      bus.emit(SessionFinished, { session, results: final });
    }
  };

  const session: Session = {
    config,
    track,
    drag,
    competitors: racers,
    player: racers.find((r) => r.entry.driver === 'player') ?? null,
    guest: racers.find((r) => r.entry.driver === 'guest') ?? null,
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
    remaining: () => null,
    gap: () => null,
    chase: () => null,
    lappedBy: () => null,
    closesIn: null,
    startsIn: () => 0,
    step,
    // Nobody walks onto a strip while it is live.
    requestReset: () => undefined,
    lift: () => false,
    carry: () => undefined,
    spotOf: () => undefined,
    setDown: () => undefined,
    trip: (index) => {
      const v = racers[index]?.car.velocity;
      if (v) set3(v, v.x * 0.25, v.y, v.z * 0.25);
    },
    results: () => final ?? classify(),
  };
  for (const r of racers) r.car.onContact = (kind, speed, point) => bus.emit(CarContact, { session, index: r.index, kind, speed, point });
  return session;
};
