import type { EventBus } from '@/shared';
import { createRng, set3 } from '@/shared';
import { buildCar, carById } from '@/features/cars';
import { createPitStop } from '@/features/pit-stop';
import type { LinePoint, Projection, Track } from '@/features/tracks';
import { buildTrack, trackById } from '@/features/tracks';
import type { VehicleBody } from '@/features/vehicle-dynamics';
import { collideVehicles } from '@/features/vehicle-dynamics';
import type { DriftJudge } from './drift-judge';
import { createDriftJudge } from './drift-judge';
import type { DriftPilot } from './drift-pilot';
import { createDriftPilot, handOf } from './drift-pilot';
import type { PlayerControl } from './session';
import type { Competitor, DriftLap, DriftRun, EntryConfig, ResultRow, Session, SessionConfig, SessionPhase } from './types';
import { CarContact, CarFinished, CarReset, CountdownTick, DriftLapJudged, DriftMarked, LapCompleted, SessionFinished, StartTone } from './types';

// One car before the judges, or two in a twin battle: the first entry leads and the second chases it. Rules in docs/RC-RACING.md.

const COUNT = 3;
const SETTLE = 1;
const HAND = 2.2;
/** A run is over after this, wherever the car is, and a battle so long after the first car is home, s. */
const CLOSING = 180;
const WAIT = 6;
/** The run-up to a battle: the chaser stands this far behind the leader, m. */
const BEHIND = 1.25;

const { atan2, hypot, max, min } = Math;

type Driver = { -readonly [K in keyof Competitor]: Competitor[K] };

/** One car on the course, with its judge and the laps it was given. */
interface Runner {
  readonly me: Driver;
  readonly judge: DriftJudge;
  readonly run: DriftRun;
  readonly laps: DriftLap[];
  readonly pilot: DriftPilot | null;
  /** Metres since the start line, below 0 on the way to it, and the furthest the car has been. */
  come: number;
  furthest: number;
  /** How close a chaser is at the moment, 0..1. */
  near: number;
}

export const createDriftSession = (config: SessionConfig, bus: EventBus, control: PlayerControl | null, prebuilt?: Track): Session => {
  const track = prebuilt ?? buildTrack(trackById(config.trackId));
  const { center, startS } = track;
  const { length } = center;
  const slot = track.grid[0];
  if (!track.marks || !slot || config.entries.length < 1 || config.entries.length > 2 || config.limit.kind !== 'laps') throw new Error('drifting takes one car or two, a drift course and a number of laps');
  const of = config.limit.laps;
  const twin = config.entries.length === 2;
  const at: Projection = { s: 0, offset: 0, distance: 0 };
  const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };

  let phase: SessionPhase = 'grid';
  let countdown = SETTLE + COUNT;
  let time = 0;
  let final: ResultRow[] | null = null;

  const enter = (entry: EntryConfig, index: number): Runner => {
    const car = buildCar(carById(entry.carId), entry.power, entry.setup, track.ground, track.barriers);
    car.place(slot.x - Math.sin(slot.yaw) * BEHIND * index, slot.z - Math.cos(slot.yaw) * BEHIND * index, slot.yaw);
    car.powertrain.start();
    car.held = true;
    // The gyro is all the help there is: what keeps other cars straight would only fight it.
    Object.assign(car.assists, { steering: 0, stability: 0 });
    center.project(car.position.x, car.position.z, at);
    const come = at.s - startS - (at.s > startS ? length : 0);
    const judge = createDriftJudge(track);
    const laps: DriftLap[] = [];
    const me: Driver = {
      index, entry, spec: carById(entry.carId), car, s: at.s, offset: at.offset, lap: 0, lapTime: null, lastLap: null, bestLap: null, lapTimes: [], lapNotes: [],
      progress: 0, place: index + 1, finished: false, finishTime: null, clock: null, penalty: 0, lastLapCalled: false, wrongWay: false, missedGate: false, offTrack: false,
      resetting: 0, waited: 0, carried: false, out: null, resets: 0, tire: entry.setup.tire, fitting: null, pit: createPitStop(track.pit, 0, length).status,
    };
    const run: DriftRun = {
      laps,
      of,
      get now() {
        return me.lapTime === null || me.finished ? null : { marks: judge.scores, spoiled: judge.spoiled };
      },
      get across() {
        return judge.across;
      },
      get points() {
        // One lap may fail when the best counts. In a battle every lap does.
        return twin ? Math.round(laps.reduce((sum, l) => sum + l.points, 0) / of) : laps.reduce((best, l) => max(best, l.points), 0);
      },
      twin: !twin
        ? null
        : {
            leads: index === 0,
            get other() {
              return (runners[1 - index] as Runner).run;
            },
            get near() {
              return (runners[1] as Runner).near;
            },
          },
    };
    const pilot = entry.driver === 'ai' ? createDriftPilot(track, car, handOf(entry.skill), createRng(config.seed * 7 + index)) : null;
    return { me, judge, run, laps, pilot, come, furthest: come, near: 0 };
  };
  const runners: Runner[] = [];
  const company = { car: null as unknown as VehicleBody, ahead: 0 };
  config.entries.forEach((e, i) => runners.push(enter(e, i)));
  const cars = runners.map((r) => r.me.car);
  const competitors = runners.map((r) => r.me);

  const classify = (): ResultRow[] => {
    const ranked = [...runners].sort((a, b) => b.run.points - a.run.points || a.me.index - b.me.index);
    return ranked.map(({ me }, i) => ({ index: me.index, name: me.entry.name, isPlayer: me.entry.driver === 'player', place: i + 1, time: me.finishTime, laps: me.lap, bestLap: me.bestLap, stops: 0, penalty: 0, lapLog: [] }));
  };
  const end = (): void => {
    phase = 'finished';
    final = classify();
    for (const row of final) (competitors[row.index] as Driver).place = row.place;
    bus.emit(SessionFinished, { session, results: final });
  };
  const callHand = (index: number): void => {
    const r = runners[index];
    if (!r || phase !== 'racing' || r.me.resetting > 0 || r.me.finished) return;
    const { me, judge } = r;
    const { car } = me;
    judge.spoil('hand');
    me.resetting = HAND;
    me.resets++;
    let post = 0;
    track.marshals.forEach((m, i) => {
      const best = track.marshals[post];
      if (best && hypot(m.x - car.position.x, m.z - car.position.z) < hypot(best.x - car.position.x, best.z - car.position.z)) post = i;
    });
    bus.emit(CarReset, { session, index, post, seconds: HAND });
  };

  const follow = (r: Runner, dt: number): void => {
    const { me, judge, laps } = r;
    const { car, index } = me;
    center.project(car.position.x, car.position.z, at, me.s);
    let ahead = at.s - me.s;
    if (Math.abs(ahead) > length / 2) ahead -= Math.sign(ahead) * length;
    me.s = at.s;
    me.offset = at.offset;
    r.come += ahead;
    // Rolling back and over the same ground again counts once.
    const gained = max(0, r.come - r.furthest);
    r.furthest = max(r.furthest, r.come);
    me.progress = max(0, r.furthest);
    const on = at.s;
    center.at(on, p);
    me.offTrack = Math.abs(at.offset) > p.half + 0.4;
    if (me.finished) return;
    if (me.lapTime !== null) {
      me.lapTime += dt;
      const mark = judge.watch(car, on, r.furthest - me.lap * length, gained, dt);
      const score = mark < 0 ? null : (judge.scores[mark] ?? null);
      if (score !== null) bus.emit(DriftMarked, { session, index, mark, score });
      const lead = runners[0];
      if (index === 1 && lead) {
        const other = lead.me.car.position;
        const apart = hypot(other.x - car.position.x, other.z - car.position.z);
        // Nobody has to stay with a leader who has thrown it away or is home.
        r.near = lead.judge.spoiled || lead.me.finished ? r.near : judge.chase(apart, lead.come - r.come, gained);
      }
    }
    if (r.furthest < me.lap * length + (me.lapTime === null ? 0 : length)) return;
    if (me.lapTime !== null) {
      const result = judge.result(index === 1);
      laps.push(result);
      me.lap++;
      me.lastLap = me.lapTime;
      const best = me.bestLap === null || me.lapTime < me.bestLap;
      if (best) me.bestLap = me.lapTime;
      me.lapTimes.push(me.lapTime);
      me.lapNotes.push('clean');
      bus.emit(LapCompleted, { session, index, lap: me.lap, time: me.lapTime, best });
      bus.emit(DriftLapJudged, { session, index, lap: me.lap, result });
    }
    if (me.lap < of) judge.fresh();
    me.lapTime = 0;
    me.lastLapCalled = me.lap === of - 1;
    if (me.lap < of) return;
    me.finished = true;
    me.finishTime = time;
    bus.emit(CarFinished, { session, index, place: competitors.filter((c) => c.finished).length });
  };

  const drive = (r: Runner, dt: number): void => {
    const { me, pilot } = r;
    const { car, entry } = me;
    if (me.resetting > 0) {
      me.resetting -= dt;
      Object.assign(car.input, { throttle: 0, brake: 0, steer: 0 });
      if (me.resetting <= 0) {
        me.resetting = 0;
        center.at(me.s, p);
        car.place(p.x, p.z, atan2(p.tx, p.tz));
      }
    } else if (me.finished) Object.assign(car.input, { throttle: 0, brake: 0.4, steer: 0 });
    else if (pilot) {
      // Nobody burns their tyres on the line.
      if (phase === 'racing') {
        const other = runners[1 - me.index];
        if (other) Object.assign(company, { car: other.me.car, ahead: other.come - r.come });
        pilot.drive(me.s, other && !other.me.finished && other.me.resetting === 0 ? company : null, dt);
        if (pilot.stuck) callHand(me.index);
      }
    } else if (control) control(car, entry.driver === 'guest' ? 'guest' : 'player');
    car.step(dt);
  };

  const step = (dt: number): void => {
    if (phase === 'finished') {
      for (const car of cars) {
        Object.assign(car.input, { throttle: 0, brake: 0.4, steer: 0 });
        car.step(dt);
      }
      if (twin) collideVehicles(cars);
      return;
    }
    if (phase === 'grid') phase = 'countdown';
    if (phase === 'countdown') {
      const tick = Math.ceil(countdown);
      countdown = max(0, countdown - dt);
      if (Math.ceil(countdown) !== tick && countdown > 0) bus.emit(CountdownTick, { session, seconds: Math.ceil(countdown) });
      if (countdown === 0) {
        phase = 'racing';
        for (const car of cars) car.held = false;
        bus.emit(StartTone, { session });
      }
    } else time += dt;
    for (const r of runners) {
      if (phase === 'racing') r.me.clock = time;
      drive(r, dt);
    }
    if (twin) collideVehicles(cars);
    if (phase !== 'racing') return;
    for (const r of runners) if (r.me.resetting === 0) follow(r, dt);
    let first = Infinity;
    let home = 0;
    for (const { me } of runners) {
      if (!me.finished) continue;
      home++;
      first = min(first, me.finishTime ?? time);
    }
    if (home === runners.length || time >= CLOSING || time >= first + WAIT) end();
  };

  const seat = (driver: EntryConfig['driver']): Runner | undefined => runners.find((r) => r.me.entry.driver === driver);
  const session: Session = {
    config,
    track,
    drift: (seat('player') ?? (runners[0] as Runner)).run,
    competitors,
    player: seat('player')?.me ?? null,
    guest: seat('guest')?.me ?? null,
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
    requestReset: callHand,
    lift: () => false,
    carry: () => undefined,
    spotOf: () => undefined,
    setDown: () => undefined,
    trip: (index) => {
      const car = cars[index];
      if (car) set3(car.velocity, 0, car.velocity.y, 0);
    },
    results: () => final ?? classify(),
  };
  for (const { me, judge } of runners)
    me.car.onContact = (kind, speed, point) => {
      // Whoever runs into the back of the leader pays for it, and the leader does not.
      if (kind === 'wall' || (kind === 'car' && me.index === 1)) judge.knock(speed);
      bus.emit(CarContact, { session, index: me.index, kind, speed, point });
    };
  return session;
};
