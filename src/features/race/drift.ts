import type { EventBus } from '@/shared';
import { clamp01, set3, wrap } from '@/shared';
import { buildCar, carById } from '@/features/cars';
import { createPitStop } from '@/features/pit-stop';
import type { LinePoint, Projection, Track } from '@/features/tracks';
import { buildTrack, trackById } from '@/features/tracks';
import type { VehicleBody } from '@/features/vehicle-dynamics';
import type { PlayerControl } from './session';
import type { Competitor, DriftLap, DriftRun, ResultRow, Session, SessionConfig, SessionPhase } from './types';
import { CarContact, CarFinished, CarReset, CountdownTick, DriftLapJudged, DriftMarked, LapCompleted, SessionFinished, StartTone } from './types';

// One car before the judges. Rules in docs/RC-RACING.md: a lap is worth so much for the line, the angle and the style, and the best lap of a run counts.

/** What a perfect lap gets for each. */
export const DRIFT_POINTS = { line: 50, angle: 30, style: 20 } as const;
/** A nose this close to a clipping point gets all of it, and none from the second on, m. */
const CLIP_NEAR = 0.35;
const CLIP_FAR = 1.5;
/** The same for the tail and the edge of a zone. */
const ZONE_NEAR = 0.65;
const ZONE_FAR = 2.2;
/** Less than this across the course is no drift, and from the second on it is all that anybody asks for, rad. */
export const DRIFTING = 0.2;
const FULL_ANGLE = 0.6;
/** Further round than this is a spin, rad. */
const SPUN = 1.75;
/** A bend, 1/m. */
const BEND = 0.1;
/** A drift that ends in the middle of a bend, and a knock against the edge, cost this much of the style. */
const STRAIGHTENED = 0.2;
const TOUCHED = 0.25;
/** For so long the car may catch itself before the judges call it straight, and so long two knocks are one, s. */
const PATIENCE = 0.25;
const ONE_KNOCK = 0.6;
const COUNT = 3;
const SETTLE = 1;
const HAND = 2.2;
/** A run is over after this, wherever the car is, s. */
const CLOSING = 180;

const { atan2, hypot, max, min } = Math;

/** Watches a car round the course. */
export const createDriftJudge = (track: Track) => {
  const { center } = track;
  const marks = track.marks ?? [];
  const { length } = center;
  /** Metres from the start line to a place on the course. */
  const fromLine = (s: number): number => wrap(s - track.startS, length);
  const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  const at: Projection = { s: 0, offset: 0, distance: 0 };
  const posts = marks.map((m) => {
    center.at(m.from, p);
    return { x: p.x + p.tz * m.out * m.side, z: p.z - p.tx * m.out * m.side };
  });
  // The lap being driven.
  let scores: (number | null)[] = marks.map(() => null);
  let nearest = marks.map(() => Infinity);
  let filled = marks.map(() => 0);
  let [bends, held, style, straight, knocked, on] = [0, 0, 1, 0, 0, false];
  let spoiled: DriftLap['spoiled'] = null;
  let across = 0;

  const fresh = (): void => {
    scores = marks.map(() => null);
    nearest = marks.map(() => Infinity);
    filled = marks.map(() => 0);
    [bends, held, style, straight, on] = [0, 0, 1, 0, false];
    spoiled = null;
  };

  return {
    get scores(): readonly (number | null)[] {
      return scores;
    },
    get spoiled() {
      return spoiled;
    },
    get across() {
      return across;
    },
    spoil: (why: 'spin' | 'hand'): void => {
      spoiled ??= why;
    },
    knock: (speed: number): void => {
      if (speed > 0.5 && knocked <= 0) style = max(0, style - TOUCHED);
      if (speed > 0.5) knocked = ONE_KNOCK;
    },
    fresh,
    /** `s` is where the car is, `round` how far it has come on this lap and `ahead` since the step before. Tells which mark is settled in this step, -1 for none. */
    watch: (car: VehicleBody, s: number, round: number, ahead: number, dt: number): number => {
      const { velocity: v, position, yaw } = car;
      const [sn, cs] = [Math.sin(yaw), Math.cos(yaw)];
      const forwards = v.x * sn + v.z * cs;
      // Positive with the nose to the right of the way the car goes.
      across = hypot(v.x, v.z) > 0.6 ? atan2(v.x * cs - v.z * sn, forwards) : 0;
      const angle = Math.abs(across);
      if (angle > SPUN) spoiled ??= 'spin';
      knocked -= dt;
      const drifting = angle > DRIFTING;
      center.at(s, p);
      if (Math.abs(p.curvature) > BEND) {
        bends += max(0, ahead);
        held += max(0, ahead) * clamp01((angle - DRIFTING / 2) / (FULL_ANGLE - DRIFTING / 2));
        // Between two bends the car has to pass through straight: only a drift that dies on the way round is a fault.
        straight = drifting || across * -p.curvature < 0 ? 0 : straight + dt;
        if (on && straight > PATIENCE) {
          style = max(0, style - STRAIGHTENED);
          on = false;
        }
        if (drifting && across * -p.curvature > 0) on = true;
      } else on = false;
      const { halfLength } = car.params.hull;
      let settled = -1;
      marks.forEach((m, i) => {
        if (scores[i] !== null) return;
        const post = posts[i];
        if (!post) return;
        if (m.kind === 'clip') {
          if (drifting) nearest[i] = min(nearest[i] ?? Infinity, hypot(position.x + sn * halfLength - post.x, position.z + cs * halfLength - post.z));
          if (round < fromLine(m.from) + 1) return;
          scores[i] = clamp01((CLIP_FAR - (nearest[i] ?? Infinity)) / (CLIP_FAR - CLIP_NEAR));
        } else {
          const long = wrap(m.to - m.from, length);
          const into = round - fromLine(m.from);
          if (into < 0) return;
          if (into <= long) {
            center.project(position.x - sn * halfLength, position.z - cs * halfLength, at, s);
            if (drifting) filled[i] = (filled[i] ?? 0) + (max(0, ahead) / long) * clamp01((ZONE_FAR - (m.out - at.offset * m.side)) / (ZONE_FAR - ZONE_NEAR));
            return;
          }
          scores[i] = clamp01(filled[i] ?? 0);
        }
        settled = i;
      });
      return settled;
    },
    result: (): DriftLap => {
      const given = scores.map((x) => x ?? 0);
      const line = given.reduce((sum, x) => sum + x, 0) / max(1, given.length);
      const angle = bends > 0 ? held / bends : 0;
      // Nobody has style who does not drift.
      const flair = style * min(1, angle * 2);
      const points = spoiled ? 0 : Math.round(line * DRIFT_POINTS.line + angle * DRIFT_POINTS.angle + flair * DRIFT_POINTS.style);
      return { marks: given, line, angle, style: flair, points, spoiled };
    },
  };
};

type Driver = { -readonly [K in keyof Competitor]: Competitor[K] };

export const createDriftSession = (config: SessionConfig, bus: EventBus, control: PlayerControl | null, prebuilt?: Track): Session => {
  const track = prebuilt ?? buildTrack(trackById(config.trackId));
  const { center, startS } = track;
  const { length } = center;
  const entry = config.entries[0];
  const slot = track.grid[0];
  if (!track.marks || !entry || !slot || config.limit.kind !== 'laps') throw new Error('drifting takes one car, a drift course and a number of laps');
  const of = config.limit.laps;
  const at: Projection = { s: 0, offset: 0, distance: 0 };
  const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  const judge = createDriftJudge(track);

  let phase: SessionPhase = 'grid';
  let countdown = SETTLE + COUNT;
  let time = 0;
  let final: ResultRow[] | null = null;
  /** Metres since the start line, below 0 on the way to it, and the furthest the car has been. */
  let come = 0;
  let furthest = 0;
  const laps: DriftLap[] = [];

  const car = buildCar(carById(entry.carId), entry.power, entry.setup, track.ground, track.barriers, 0);
  car.place(slot.x, slot.z, slot.yaw);
  car.powertrain.start();
  car.held = true;
  // The gyro is all the help there is: what keeps other cars straight would only fight it.
  Object.assign(car.assists, { steering: 0, stability: 0 });
  center.project(car.position.x, car.position.z, at);
  come = furthest = at.s - startS - (at.s > startS ? length : 0);
  const me: Driver = {
    index: 0, entry, spec: carById(entry.carId), car, s: at.s, offset: at.offset, lap: 0, lapTime: null, lastLap: null, bestLap: null, lapTimes: [], lapNotes: [],
    progress: 0, place: 1, finished: false, finishTime: null, clock: null, penalty: 0, lastLapCalled: false, wrongWay: false, missedGate: false, offTrack: false,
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
      return laps.reduce((best, l) => max(best, l.points), 0);
    },
  };

  const classify = (): ResultRow[] => [{ index: 0, name: entry.name, isPlayer: entry.driver === 'player', place: 1, time: me.finishTime, laps: me.lap, bestLap: me.bestLap, stops: 0, penalty: 0, lapLog: [] }];
  const end = (): void => {
    phase = 'finished';
    final = classify();
    bus.emit(SessionFinished, { session, results: final });
  };
  const callHand = (): void => {
    if (phase !== 'racing' || me.resetting > 0 || me.finished) return;
    judge.spoil('hand');
    me.resetting = HAND;
    me.resets++;
    let post = 0;
    track.marshals.forEach((m, i) => {
      const best = track.marshals[post];
      if (best && hypot(m.x - car.position.x, m.z - car.position.z) < hypot(best.x - car.position.x, best.z - car.position.z)) post = i;
    });
    bus.emit(CarReset, { session, index: 0, post, seconds: HAND });
  };

  const follow = (dt: number): void => {
    center.project(car.position.x, car.position.z, at, me.s);
    let ahead = at.s - me.s;
    if (Math.abs(ahead) > length / 2) ahead -= Math.sign(ahead) * length;
    me.s = at.s;
    me.offset = at.offset;
    come += ahead;
    // Rolling back and over the same ground again counts once.
    const gained = max(0, come - furthest);
    furthest = max(furthest, come);
    me.progress = max(0, furthest);
    center.at(at.s, p);
    me.offTrack = Math.abs(at.offset) > p.half + 0.4;
    if (me.lapTime !== null) {
      me.lapTime += dt;
      const mark = judge.watch(car, at.s, furthest - me.lap * length, gained, dt);
      const score = mark < 0 ? null : (judge.scores[mark] ?? null);
      if (score !== null) bus.emit(DriftMarked, { session, index: 0, mark, score });
    }
    if (furthest < me.lap * length + (me.lapTime === null ? 0 : length)) return;
    if (me.lapTime !== null) {
      const result = judge.result();
      laps.push(result);
      me.lap++;
      me.lastLap = me.lapTime;
      const best = me.bestLap === null || me.lapTime < me.bestLap;
      if (best) me.bestLap = me.lapTime;
      me.lapTimes.push(me.lapTime);
      me.lapNotes.push('clean');
      bus.emit(LapCompleted, { session, index: 0, lap: me.lap, time: me.lapTime, best });
      bus.emit(DriftLapJudged, { session, index: 0, lap: me.lap, result });
    }
    judge.fresh();
    me.lapTime = 0;
    me.lastLapCalled = me.lap === of - 1;
    if (me.lap < of) return;
    me.finished = true;
    me.finishTime = time;
    bus.emit(CarFinished, { session, index: 0, place: 1 });
    end();
  };

  const step = (dt: number): void => {
    if (phase === 'finished') {
      Object.assign(car.input, { throttle: 0, brake: 0.4, steer: 0 });
      car.step(dt);
      return;
    }
    if (phase === 'grid') phase = 'countdown';
    if (phase === 'countdown') {
      const tick = Math.ceil(countdown);
      countdown = max(0, countdown - dt);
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
        center.at(me.s, p);
        car.place(p.x, p.z, atan2(p.tx, p.tz));
      }
    } else if (control) control(car, entry.driver === 'guest' ? 'guest' : 'player');
    car.step(dt);
    if (phase !== 'racing') return;
    if (me.resetting === 0) follow(dt);
    if (time >= CLOSING && !me.finished) end();
  };

  const session: Session = {
    config,
    track,
    drift: run,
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
    trip: () => set3(car.velocity, 0, car.velocity.y, 0),
    results: () => final ?? classify(),
  };
  car.onContact = (kind, speed, point) => {
    if (kind === 'wall') judge.knock(speed);
    bus.emit(CarContact, { session, index: 0, kind, speed, point });
  };
  return session;
};
