import type { EventBus } from '@/shared';
import { clamp, createRng, set3, wrap } from '@/shared';
import type { AiDriver, AiSituation, Rival } from '@/features/ai-drivers';
import { createAiDriver } from '@/features/ai-drivers';
import { buildCar, carById } from '@/features/cars';
import type { PitStop } from '@/features/pit-stop';
import { createPitStop, PIT_SPEED } from '@/features/pit-stop';
import type { LinePoint, Projection, Track } from '@/features/tracks';
import { buildTrack, EDGE_GAP, trackById } from '@/features/tracks';
import { collideVehicles } from '@/features/vehicle-dynamics';
import { bend, bentAll, repairSeconds, straighten } from './breakages';
import { createTyreCare } from './tyres';
import type { Competitor, EntryConfig, ResultRow, Seat, Session, SessionConfig, SessionPhase } from './types';
import { createGapBook } from './gaps';
import { createRunUp } from './run-up';
import { ArmBent, CarContact, CarFinished, CarReleased, CarReset, CountdownTick, GatePassed, HelpWanted, KnockedOut, LapCompleted, PenaltyGiven, PitService, SessionFinished, StartTone } from './types';

const COUNTDOWN = 3.8;
/** A marshal reacts, runs to the car, and sets it down. */
const MARSHAL_REACTION = 0.7;
const MARSHAL_SPEED = 5.5;
/** Real finals give the last lap at most this long once the time is up. */
const LAST_LAP_LIMIT = 40;
/** Lap races have no such rule: cars a lap down get longer before they are classified as they are. */
const LAP_RACE_WAIT = 75;
/** A car knocked out rolls to a stop before it is picked up, seconds. */
const ROLL_OUT = 2.5;
const STAGGER = 1.5;
/** Seconds after which a landing in freestyle is one. */
export const SETTLED = 0.6;
/** Practice starts at once, or as soon as a nitro engine has caught. */
const SOLO_COUNTDOWN = { electric: 0.6, nitro: 1.6 };
/** A gate crossed off the track still counts when the car is back on it within this many metres. */
const REJOIN = 4;
/** A marshal never sets a car down closer than this in front of the next gate. */
const RUN_UP = 0.8;
/** Marshals come unasked to a car that cannot help itself: seconds beyond the edging, and at rest on the roof. */
const OVER_EDGE = 1.5;
const ON_ROOF = 0.5;
/** How long the posts leave a car to the person on duty. */
export const DUTY_PATIENCE = 10;
export const JUMP_START_PENALTY = 10;
/** Among newcomers, in a handicap and in a knockout, where ten seconds would mean nothing, race control keeps every car on its slot until the tone. */
export const heldToTone = (config: SessionConfig): boolean => config.start === 'grid' && (config.difficulty === 'easy' || config.headStarts !== undefined || config.knockout === true);

/** Share of the other AI drivers this one is better than on the day. Alone it is the best. */
export const standingIn = (entries: readonly EntryConfig[], index: number): number => {
  const me = entries[index];
  if (!me || me.driver !== 'ai') return 1;
  if (me.standing !== undefined) return me.standing;
  const others = entries.flatMap((e, i) => (e.driver === 'ai' && i !== index ? [{ skill: e.skill, i }] : []));
  return others.length === 0 ? 1 : others.filter((o) => o.skill < me.skill || (o.skill === me.skill && o.i > index)).length / others.length;
};

/** The people behind their cars: reads the devices of a seat and writes the car's input each step. */
export type PlayerControl = (car: Competitor['car'], seat: Seat) => void;

type Racer = { -readonly [K in keyof Competitor]: Competitor[K] } & {
  gate: number;
  readonly stop: PitStop;
  readonly ai: AiDriver;
  readonly now: AiSituation;
  against: number;
  /** Pit stops and marshals up to the last lap completed. */
  seenStops: number;
  seenResets: number;
  missedFor: number;
  /** Seconds beyond the edging, on the ground. */
  outFor: number;
  /** Seconds at rest on the roof or a side. */
  overFor: number;
  /** Signed distance to the next gate on the previous step. */
  gateGap: number;
  /** Rolled past the next gate beside the track: it counts once the car has rejoined. */
  wide: boolean;
  /** Seconds after the tone at which the driver may, or an AI driver does, go. */
  readonly go: number;
  readonly slotX: number;
  readonly slotZ: number;
  /** Knocked out and standing in its pit box. */
  parked: boolean;
};

/** Share of its pace a car loses with one arm bent as far as it goes, and the metres a stop for repairs costs. */
const BENT_COST = 0.03;
const STOP_METRES = 90;

/** Share of a lap a car has to be ahead before it laps the one in front of it. */
const LAPPING = 0.6;

export const createSession = (config: SessionConfig, bus: EventBus, control: PlayerControl | null, prebuilt?: Track): Session => {
  const track = prebuilt ?? buildTrack(trackById(config.trackId));
  const { center, checkpoints } = track;
  const length = center.length;
  const gates = checkpoints.length;
  const spacing = length / gates;
  const rng = createRng(config.seed);
  const { limit } = config;
  const endless = limit.kind === 'open';
  const staggered = config.start === 'staggered';
  const solo = config.mode === 'practice' || config.mode === 'trial' || config.mode === 'tutorial' || config.mode === 'freestyle';
  const freestyle = config.mode === 'freestyle';
  const p: Projection = { s: 0, offset: 0, distance: 0 };
  const line: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };

  let phase: SessionPhase = 'grid';
  let countdown = solo ? SOLO_COUNTDOWN[config.entries.some((e) => e.power === 'nitro') ? 'nitro' : 'electric'] : COUNTDOWN;
  let time = 0;
  let waited = 0;
  /** Freestyle: how long the car has been on its wheels. */
  let landed = 0;
  let final: ResultRow[] | null = null;

  /** Race time used up. A penalty counts at once, so ten seconds can never cost less than ten seconds of racing. */
  const used = (r: Competitor): number => (freestyle ? time : (r.clock ?? 0) + r.penalty);
  const gaps = createGapBook(gates);
  const runUp = createRunUp(track);
  /** In a staggered heat every car is timed on its own clock, which starts at its first gate. */
  const clockOf = (r: Competitor | undefined): number => (staggered ? (r?.clock ?? 0) : time);
  const signed = (a: number): number => a - length * Math.round(a / length);

  const tyres = createTyreCare(track, config, solo);
  const cars = config.entries.map((e) => buildCar(carById(e.carId), e.power, e.setup, track.ground, track.barriers, tyres.wetness));
  const rivals: Rival[] = [];
  const racers: Racer[] = config.entries.map((entry, index) => {
    const car = cars[index];
    const slot = track.grid[index];
    if (!car || !slot) throw new Error('more entries than grid slots');
    car.place(slot.x, slot.z, slot.yaw);
    car.powertrain.start();
    car.held = true;
    center.project(slot.x, slot.z, p);
    const isPerson = entry.driver !== 'ai';
    car.assists.steering = isPerson ? config.assists.steering : 0.6;
    car.assists.stability = isPerson ? config.assists.stability : 0.6;
    car.assists.tricks = freestyle;
    // Keys know only all or nothing. Rivals feather the trigger, and do not need it.
    car.assists.revs = isPerson && config.assists.stability > 0;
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
      lapNotes: [],
      seenStops: 0,
      seenResets: 0,
      progress: signed(p.s - track.startS),
      place: index + 1,
      finished: false,
      out: null,
      finishTime: null,
      clock: null,
      penalty: 0,
      lastLapCalled: false,
      wrongWay: false,
      missedGate: false,
      offTrack: false,
      resetting: 0,
      resets: 0,
      waited: 0,
      carried: false,
      tire: entry.setup.tire,
      fitting: null,
      pit: stop.status,
      gate: 0,
      stop,
      ...(config.teams && { team: config.teams.findIndex((t) => t.cars.includes(index)) }),
      ai: createAiDriver({
        track,
        car,
        difficulty: config.difficulty,
        skill: entry.skill,
        standing: standingIn(config.entries, index),
        rng: createRng(rng.int(1, 1e9)),
        box: index,
        ownClock: staggered,
        novice: config.duty === true,
        ...(entry.habit && { habit: entry.habit }),
        // Filled below, once every car exists.
        rivals: rivals as readonly Rival[],
      }),
      now: { s: p.s, offset: p.offset, remaining: Infinity, held: true, broken: false },
      against: 0,
      missedFor: 0,
      outFor: 0,
      overFor: 0,
      gateGap: signed(track.startS - p.s),
      wide: false,
      go: staggered ? index * STAGGER : (config.headStarts?.[index] ?? 0) + (isPerson ? 0 : (rng.range(0.1, 0.32) - entry.skill * 0.06) * (entry.habit === 'starter' ? 0.35 : 1)),
      slotX: slot.x,
      slotZ: slot.z,
      parked: false,
    };
  });
  rivals.push(...racers);
  const order = [...racers];
  const people = racers.filter((r) => r.entry.driver !== 'ai');

  const session: Session = {
    config,
    track,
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
    get wetness() {
      return tyres.wetness;
    },
    get rain() {
      return tyres.rain;
    },
    weatherAt: tyres.at,
    remaining: (index) => {
      const r = racers[index];
      return limit.kind === 'time' && r ? Math.max(0, limit.seconds - used(r)) : null;
    },
    gap: (index, leader) => gaps.gap(index, leader, clockOf(racers[index])),
    chase: (rear, front) => gaps.chase(rear, front, clockOf(racers[rear])),
    lappedBy: (index) => {
      const r = racers[index];
      if (!r || endless || phase !== 'racing' || r.finished || r.resetting > 0 || r.pit.inLane) return null;
      for (const o of racers) {
        if (o === r || o.finished || o.resetting > 0 || o.pit.inLane || o.progress - r.progress < length * LAPPING) continue;
        const behind = signed(r.s - o.s);
        if (behind > 0 && behind < Math.max(2.5, o.car.speed * 0.8)) return o;
      }
      return null;
    },
    get closesIn() {
      return limit.kind === 'time' && phase === 'racing' && waited > 0 ? Math.max(0, LAST_LAP_LIMIT - waited) : null;
    },
    startsIn: (index) => (phase === 'racing' && racers[index]?.car.held && config.headStarts ? Math.max(0, (config.headStarts[index] ?? 0) - time) : 0),
    step: (dt) => step(dt),
    requestReset: (index) => {
      const r = racers[index];
      if (r && r.resetting === 0 && phase === 'racing') beginReset(r);
    },
    lift: (index) => {
      const r = racers[index];
      if (!r || r.resetting !== Infinity || r.carried) return false;
      r.carried = true;
      sortLoose();
      return true;
    },
    carry: (index, x, z, yaw) => {
      if (racers[index]?.carried) racers[index].car.place(x, z, yaw);
    },
    spotOf: (index, out) => {
      const r = racers[index];
      if (r) center.at(spotFor(r), out);
    },
    setDown: (index) => {
      const r = racers[index];
      if (!r?.carried) return;
      r.carried = false;
      r.resetting = 0;
      sortLoose();
      putBack(r);
    },
    trip: (index) => {
      const v = racers[index]?.car.velocity;
      if (v) set3(v, v.x * 0.25, v.y, v.z * 0.25);
    },
    results: () => final ?? classify(),
  };

  for (const r of racers)
    r.car.onContact = (kind, speed, point) => {
      bus.emit(CarContact, { session, index: r.index, kind, speed, point });
      if (!config.breakages || phase !== 'racing' || r.finished) return;
      const wheel = bend(r.car, kind, speed, point);
      if (wheel !== null) bus.emit(ArmBent, { session, index: r.index, wheel });
    };

  /** Cars that can be driven into: all but the one in somebody's hands. */
  let loose = cars;
  const sortLoose = (): void => {
    loose = racers.filter((r) => !r.carried && !r.parked).map((r) => r.car);
  };

  const beginReset = (r: Racer): void => {
    r.resets++;
    if (config.duty) {
      r.resetting = Infinity;
      r.waited = 0;
      bus.emit(HelpWanted, { session, index: r.index });
    } else sendPost(r);
  };

  /** The post nearest to a car, and how long its marshal needs to get there. */
  const nearest = (r: Racer): { readonly post: number; readonly seconds: number } => {
    let post = 0;
    let near = Infinity;
    track.marshals.forEach((m, i) => {
      const d = Math.hypot(m.x - r.car.position.x, m.z - r.car.position.z);
      if (d < near) {
        near = d;
        post = i;
      }
    });
    return { post, seconds: MARSHAL_REACTION + Math.min(near, 10) / MARSHAL_SPEED };
  };

  const sendPost = (r: Racer): void => {
    const { post, seconds } = nearest(r);
    r.resetting = seconds;
    bus.emit(CarReset, { session, index: r.index, post, seconds });
  };

  /** Into the box it would have pitted in, out of everybody's way. */
  const park = (r: Racer): void => {
    const box = track.pit.boxes[r.index % track.pit.boxes.length];
    if (!box) return;
    r.car.place(box.x, box.z, box.yaw);
    r.car.held = true;
    r.parked = true;
    r.pit.servicing = false;
    sortLoose();
    center.project(box.x, box.z, p);
    r.s = p.s;
    r.offset = p.offset;
  };

  /** A knockout: once all but the last have done this lap, the last is out. Whoever is laps down goes with it. */
  const knockOut = (lap: number): void => {
    if (!config.knockout || lap < 2) return;
    const running = racers.filter((r) => r.out === null);
    const left = Math.max(1, racers.length - lap + 1);
    if (running.length <= left || running.filter((r) => r.lap >= lap).length < left) return;
    const late = running.filter((r) => r.lap < lap).sort((a, b) => a.progress - b.progress);
    for (const r of late) {
      r.out = lap;
      r.finished = true;
      r.finishTime = r.clock ?? time;
    }
    rank();
    late.forEach((r, i) => {
      const { post, seconds } = nearest(r);
      r.resetting = Math.max(ROLL_OUT, seconds);
      bus.emit(KnockedOut, { session, index: r.index, place: r.place, left: running.length - 1 - i, post, seconds: r.resetting });
    });
  };

  /** Where the car last had valid progress, with room to reach the next gate and jump. */
  const spotFor = (r: Racer): number => {
    let s = wrap(track.startS + r.progress, length);
    // The next gate has to be rolled over: a car set down on its line would never get past it.
    const gate = checkpoints[r.gate] ?? 0;
    if (signed(gate - s) < RUN_UP) s = wrap(gate - RUN_UP, length);
    // Jumps need a run-up, so go back to before the take-off.
    for (const j of track.jumps) {
      const past = signed(s - j.takeoff);
      if (past > -2.2 && past < wrap(j.landing - j.takeoff, length) + 0.8) s = wrap(j.takeoff - 3, length);
    }
    return s;
  };

  /** Sets the car down there on the line, clear of other cars. */
  const putBack = (r: Racer): void => {
    let s = spotFor(r);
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
    r.wide = false;
    r.missedGate = false;
    r.missedFor = 0;
    r.outFor = 0;
    r.overFor = 0;
    r.against = 0;
    r.wrongWay = false;
  };

  const passGate = (r: Racer): void => {
    const gate = r.gate;
    r.gate = (gate + 1) % gates;
    gaps.pass(r.index, clockOf(r));
    bus.emit(GatePassed, { session, index: r.index, gate });
    if (gate !== 0) return;
    if (r.lapTime === null) {
      // First crossing. On a grid start the clock has run since the tone; staggered cars start theirs here.
      if (staggered || solo) r.clock = 0;
      r.lapTime = r.clock ?? 0;
      return;
    }
    if (r.finished) return;
    r.lap++;
    const t = r.lapTime;
    r.lapTimes.push(t);
    r.lapNotes.push(r.resets > r.seenResets ? 'marshal' : r.pit.stops > r.seenStops ? 'stop' : 'clean');
    r.seenResets = r.resets;
    r.seenStops = r.pit.stops;
    r.lastLap = t;
    // A lap begun before the tone is shorter than any other: it counts, but not as a fastest lap.
    const best = (r.lap > 1 || r.penalty === 0) && (r.bestLap === null || t < r.bestLap);
    if (best) r.bestLap = t;
    r.lapTime = 0;
    bus.emit(LapCompleted, { session, index: r.index, lap: r.lap, time: t, best });
    const clock = r.clock ?? time;
    const done = freestyle ? false : limit.kind === 'laps' ? r.lap >= limit.laps : limit.kind === 'time' && used(r) >= limit.seconds;
    if (done) {
      r.finished = true;
      r.finishTime = clock;
      r.progress = r.lap * length;
      rank();
      bus.emit(CarFinished, { session, index: r.index, place: r.place });
    }
    knockOut(r.lap);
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
    // A car whose middle is over the edging is on the wrong side of it.
    const width = line.half + (r.pit.inLane ? 2.2 : EDGE_GAP + 0.05);
    r.offTrack = Math.abs(p.offset) > width;

    const gap = signed((checkpoints[r.gate] ?? 0) - p.s);
    // A gate counts when the car rolls over it, not when it appears beyond it, and only on the track:
    // whoever runs wide past one has to rejoin right after it.
    if (gap <= 0 && r.gateGap > 0 && r.gateGap - gap < 1.5) r.wide = true;
    else if (gap > 0 || gap < -REJOIN) r.wide = false;
    if (r.wide && !r.offTrack) {
      r.wide = false;
      passGate(r);
      r.gateGap = signed((checkpoints[r.gate] ?? 0) - p.s);
    } else r.gateGap = gap;
    r.missedGate = (r.gateGap < -0.3 && !r.wide) || r.gateGap > spacing + 6;
    const previous = (r.gate + gates - 1) % gates;
    const started = r.lapTime !== null;
    const base = !started ? 0 : r.lap * length + previous * spacing;
    if (!r.finished) {
      const reached = !started ? Math.min(0, -r.gateGap) : base + (r.gateGap > spacing + 6 ? 0 : clamp(spacing - r.gateGap, 0, spacing));
      // Nothing is gained beside the track or past a missed gate: a marshal puts the car back where it left.
      r.progress = r.offTrack || r.missedGate ? Math.min(r.progress, reached) : reached;
    }

    const v = car.velocity.x * line.tx + car.velocity.z * line.tz;
    r.against = v < -0.8 && !r.pit.inLane ? r.against + dt : v > 0.3 ? 0 : r.against;
    r.wrongWay = r.against > 0.9;
    r.missedFor = r.missedGate ? r.missedFor + dt : 0;
    if (!r.offTrack) r.outFor = 0;
    else if (car.airTime === 0) r.outFor += dt;
    r.overFor = car.upright < 0.2 && car.speed < 0.8 ? r.overFor + dt : 0;
    if ((r.missedFor > 5 || r.outFor > OVER_EDGE || r.overFor > ON_ROOF) && r.resetting === 0 && !r.pit.servicing) beginReset(r);
  };

  /** Laps first, then time. Staggered cars started at different moments, so those still running compare by pace. */
  const compare = (a: Racer, b: Racer): number => {
    if (config.knockout) return (b.out ?? Infinity) === (a.out ?? Infinity) ? b.progress - a.progress : (b.out ?? Infinity) - (a.out ?? Infinity);
    if (a.finished && b.finished)
      return b.lap - a.lap || (a.finishTime ?? 0) + a.penalty - (b.finishTime ?? 0) - b.penalty;
    if (staggered) return b.progress / Math.max(1, b.clock ?? 1) - a.progress / Math.max(1, a.clock ?? 1);
    if (limit.kind === 'laps' && a.finished !== b.finished) return a.finished ? -1 : 1;
    return b.progress - a.progress;
  };
  /** The result sheet: a car that never took the flag stands behind those that did on the same laps. */
  const settle = (a: Racer, b: Racer): number => {
    if (config.knockout) return compare(a, b);
    if (a.lap !== b.lap || a.finished === b.finished) return b.lap - a.lap || (a.finished ? compare(a, b) : b.progress - a.progress);
    return a.finished ? -1 : 1;
  };
  const rank = (by = compare): void => {
    // The result stands once it is out, whatever the cars still rolling do.
    if (final) return;
    order.sort(by);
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
        time: r.finishTime === null ? null : r.finishTime + r.penalty,
        laps: r.lap,
        bestLap: r.bestLap,
        stops: r.pit.stops,
        penalty: r.penalty,
        ...(r.out !== null && { out: r.out }),
        lapLog: r.lapTimes.map((time, i) => ({ time, note: r.lapNotes[i] ?? 'clean' })),
      }));

  /** What an AI driver plans its stops with. In a timed race it extrapolates from its own pace. */
  const metresLeft = (r: Racer): number => {
    if (limit.kind === 'open') return Infinity;
    if (limit.kind === 'laps') return Math.max(0, limit.laps * length - r.progress);
    const clock = r.clock ?? 0;
    const pace = r.progress > length ? r.progress / Math.max(1, clock) : 6.5;
    const total = Math.ceil((r.progress + Math.max(0, limit.seconds - used(r)) * pace) / length) * length;
    return Math.max(0, total - r.progress);
  };

  const close = (): void => {
    phase = 'finished';
    rank(settle);
    final = classify();
    bus.emit(SessionFinished, { session, results: final });
  };

  const step = (dt: number): void => {
    if (phase === 'grid') phase = 'countdown';
    if (phase === 'countdown') {
      const before = Math.ceil(countdown);
      countdown = Math.max(0, countdown - dt);
      const now = Math.ceil(countdown);
      if (now !== before && now > 0 && now <= 3 && !solo) bus.emit(CountdownTick, { session, seconds: now });
      // A driver's own car is live once the count begins: patience is part of the start.
      if (!solo && !staggered && !heldToTone(config) && now <= 3)
        for (const me of people) {
          me.car.held = false;
          if (me.penalty === 0 && Math.hypot(me.car.position.x - me.slotX, me.car.position.z - me.slotZ) > 0.15) {
            me.penalty = JUMP_START_PENALTY;
            bus.emit(PenaltyGiven, { session, index: me.index, seconds: JUMP_START_PENALTY, reason: 'jump-start' });
          }
        }
      if (countdown === 0) {
        phase = 'racing';
        bus.emit(StartTone, { session });
      }
    }
    const live = phase === 'racing' || phase === 'finished';
    if (live) time += dt;
    if (live) tyres.step(dt, time, racers);

    for (const r of racers) {
      if (r.parked) continue;
      const { car, now } = r;
      if (live && !r.finished) {
        if (car.held && !r.pit.servicing && time >= r.go) {
          car.held = false;
          if (staggered || config.headStarts) bus.emit(CarReleased, { session, index: r.index });
        }
        if (!staggered && !solo) r.clock = time;
        else if (r.clock !== null) r.clock += dt;
        if (r.lapTime !== null) r.lapTime += dt;
        if (!r.lastLapCalled && !freestyle)
          r.lastLapCalled =
            limit.kind === 'laps' ? r.lapTime !== null && r.lap === limit.laps - 1 : limit.kind === 'time' && r.clock !== null && used(r) >= limit.seconds;
      }
      const { driver } = r.entry;
      if (driver === 'ai' || r.finished) {
        now.s = r.s;
        now.offset = r.offset;
        now.remaining = metresLeft(r);
        // In the marshal's hands counts as held, so the driver starts afresh once it is set down.
        now.held = car.held || r.resetting > 0;
        now.broken = config.breakages === true && now.remaining < Infinity && bentAll(car) * BENT_COST * now.remaining > STOP_METRES;
        r.ai.update(dt, now);
        if (r.finished) car.input.throttle = Math.min(car.input.throttle, 0.4);
        if (live && r.ai.wantsReset && r.resetting === 0) beginReset(r);
      } else if (control) {
        control(car, driver);
        // A finger already on the trigger makes a clean launch at the tone, not spinning wheels before it.
        if (heldToTone(config) && (phase === 'countdown' || session.startsIn(r.index) > 0)) car.input.throttle = 0;
      }

      if (r.resetting > 0) {
        car.input.throttle = 0;
        // Held for longer, the brake would become reverse.
        car.input.brake = r.resetting < Infinity || car.speed > 0.4 ? 1 : 0;
        r.resetting = Math.max(0, r.resetting - dt);
        r.waited += dt;
        if (r.resetting === Infinity && !r.carried && r.waited > DUTY_PATIENCE) sendPost(r);
        if (r.resetting === 0) {
          if (r.out === null) putBack(r);
          else park(r);
        }
      }
      // The lane limiter works for everyone.
      if (r.pit.inLane && car.speed > PIT_SPEED) {
        car.input.throttle = 0;
        car.input.brake = Math.max(car.input.brake, Math.min(1, (car.speed - PIT_SPEED) * 0.8));
      }
      if (r.pit.servicing) car.held = true;
      // The help turns the wheels, not the wheel in the driver's hand: what they ask for stays as it is.
      const asked = car.input.steer;
      if (live && !freestyle && driver !== 'ai' && !r.finished && !r.pit.inLane && r.resetting === 0) car.input.steer = runUp.steer(car, r.s, r.offset, asked);
      if (!r.carried) car.step(dt);
      car.input.steer = asked;
    }
    collideVehicles(loose);
    if (!live) {
      // An early starter may cross the line before the tone: the lap is good, the penalty stands.
      for (const r of racers) track1(r, dt);
      return;
    }

    for (const r of racers) {
      if (r.parked) continue;
      track1(r, dt);
      if (r.resetting > 0 || r.finished) continue;
      const event = r.stop.step(dt, r.s, r.offset, line.half, r.car.speed, r.car.input.throttle, r.car.powertrain);
      if (event) {
        if (event === 'start') {
          tyres.look(r, time);
          if (config.breakages) r.stop.alsoWork(repairSeconds(r.car));
        } else {
          tyres.fit(r);
          if (config.breakages) straighten(r.car);
          r.car.held = false;
        }
        bus.emit(PitService, { session, index: r.index, state: event });
      }
    }
    rank();
    if (phase === 'racing' && freestyle && limit.kind === 'time') {
      // A jump begun in time counts: the horn waits until the car is down and rolling, or beyond help.
      landed = racers.every((r) => r.car.airTime === 0) ? landed + dt : 0;
      if (time >= limit.seconds && (landed > SETTLED || time > limit.seconds + 4)) {
        for (const r of racers) r.finished = true;
        close();
      }
    } else if (phase === 'racing' && !endless) {
      // Also when nobody has made it home a last lap's time after the clock ran out.
      const stranded = limit.kind === 'time' && time > limit.seconds + LAST_LAP_LIMIT + (staggered ? STAGGER * racers.length : 0);
      // An early starter may be home before the time is up, which must not shorten the others' last lap.
      const flagged = !config.knockout && racers.some((r) => r.finished) && (limit.kind === 'laps' || time >= limit.seconds);
      if (stranded || flagged) waited += dt;
      const home = racers.every((r) => r.finished);
      // The last lap of a timed race has a limit for everybody. A lap race waits for the people in it.
      const over = limit.kind === 'time' ? waited > LAST_LAP_LIMIT : waited > LAP_RACE_WAIT && people.every((r) => r.finished);
      if (home || over) {
        close();
      }
    }
  };
  return session;
};
