import { createRng } from '@/shared';
import type { Moment } from './moments';

export type ShotKind = 'stand' | 'trackside' | 'post' | 'flyby' | 'orbit' | 'onboard';

export interface Shot {
  readonly start: number;
  readonly end: number;
  readonly car: number;
  readonly kind: ShotKind;
  /** When the camera should be best placed: the moment itself, or the middle of the shot. */
  readonly anchor: number;
  /** A long flight: when it took off. The camera then stands beside the middle of it. */
  readonly from?: number;
}

export interface SlowSegment {
  readonly start: number;
  readonly end: number;
  readonly rate: number;
}

export interface Cut {
  readonly shots: readonly Shot[];
  readonly slow: readonly SlowSegment[];
  /** The best moments in order of time, few enough to mark on the time bar. */
  readonly highlights: readonly Moment[];
}

export interface CutOptions {
  readonly cars: number;
  /** The car the story is about: the player's, or the winner's. */
  readonly hero: number;
  readonly seed: number;
  /** Shows this car alone, whatever the others are up to. */
  readonly only?: number | undefined;
}

const LEAD = 1.6;
const TAIL = 1.4;
const MIN_SHOT = 2.5;
const MAX_FILL = 6;
const SLOW_AIR = 0.45;
/** Long flights in turn: from beside, from the stand, and from the car itself. */
const FLIGHTS: readonly ShotKind[] = ['flyby', 'stand', 'onboard'];
/** Seconds in the air from which one place at the landing no longer sees the whole jump. */
const LONG_AIR = 0.9;
const SLOW_RATE = 0.35;
const SLOW_EVERY = 10;
/** More marks than this and none of them stands out. */
const HIGHLIGHTS = 12;
/** Seconds round a moment in which it counts as going on. */
const AROUND = 1.2;
const FILLERS: readonly ShotKind[] = ['stand', 'trackside', 'onboard', 'post', 'orbit', 'trackside', 'stand', 'post', 'onboard'];

const score = (m: Moment, hero: number): number => {
  const weight = m.kind === 'jump' ? 1 + m.strength * 3 : m.kind === 'overtake' ? 2 + m.strength : 1 + m.strength * 0.5;
  return m.car === hero ? weight * 2 : weight;
};

/** Edits the recording: shots around its best moments, the hero's lap in between. Covers 0..duration. */
export const planShots = (duration: number, moments: readonly Moment[], { cars, hero: star, seed, only }: CutOptions): Cut => {
  const rng = createRng(seed);
  const hero = only ?? star;
  const picked: { from: number; to: number; m: Moment }[] = [];
  for (const m of [...moments].sort((a, b) => score(b, hero) - score(a, hero))) {
    if (m.car < 0 || m.car >= cars || (only !== undefined && m.car !== only)) continue;
    const from = Math.max(0, m.time - LEAD);
    const to = Math.min(duration, m.end + TAIL);
    if (to - from < 1.5 || picked.some((p) => from < p.to && to > p.from)) continue;
    picked.push({ from, to, m });
  }
  const highlights = picked.slice(0, HIGHLIGHTS).map((p) => p.m).sort((a, b) => a.time - b.time);
  picked.sort((a, b) => a.from - b.from);

  const shots: { start: number; end: number; car: number; kind: ShotKind; anchor: number; from?: number }[] = [];
  let filler = rng.int(0, FILLERS.length - 1);
  let jumpKind: ShotKind = 'flyby';
  let flights = 0;
  const previous = (): ShotKind | undefined => shots[shots.length - 1]?.kind;
  const nextFiller = (): ShotKind => {
    let kind = FILLERS[filler++ % FILLERS.length] ?? 'stand';
    if (kind === previous()) kind = FILLERS[filler++ % FILLERS.length] ?? 'trackside';
    return kind;
  };
  /** Covers from..to with filler shots; a sliver goes to the neighbouring shot. */
  const fill = (from: number, to: number): void => {
    const gap = to - from;
    if (gap <= 0) return;
    const last = shots[shots.length - 1];
    if (gap < MIN_SHOT && last) {
      last.end = to;
      return;
    }
    const count = Math.max(1, Math.ceil(gap / MAX_FILL));
    for (let i = 0; i < count; i++) {
      const start = from + (gap * i) / count;
      const end = i === count - 1 ? to : from + (gap * (i + 1)) / count;
      const car = only === undefined && cars > 1 && rng.next() < 0.2 ? rng.int(0, cars - 1) : hero;
      shots.push({ start, end, car, kind: nextFiller(), anchor: start + Math.min(2, (end - start) / 2) });
    }
  };

  let t = 0;
  for (const p of picked) {
    // A moment right after the previous one, or right at the start, takes the gap with it.
    let from = p.from;
    if (from - t < MIN_SHOT && shots.length === 0) from = t;
    fill(t, from);
    from = shots[shots.length - 1]?.end ?? t;
    let kind: ShotKind;
    const long = p.m.kind === 'jump' && p.m.strength >= LONG_AIR;
    if (p.m.kind === 'jump') {
      if (long) kind = FLIGHTS[flights++ % FLIGHTS.length] ?? 'flyby';
      else {
        kind = jumpKind;
        jumpKind = jumpKind === 'flyby' ? 'trackside' : 'flyby';
      }
    } else if (p.m.kind === 'overtake') kind = previous() === 'post' ? 'stand' : 'post';
    else kind = previous() === 'trackside' ? 'post' : 'trackside';
    shots.push({ start: from, end: p.to, car: p.m.car, kind, anchor: p.m.kind === 'jump' ? p.m.end : p.m.time, ...(long && kind === 'flyby' ? { from: p.m.time } : {}) });
    t = p.to;
  }
  fill(t, duration);

  const slow: SlowSegment[] = [];
  let last = -Infinity;
  for (const p of picked) {
    if (p.m.kind !== 'jump' || p.m.strength < SLOW_AIR || p.m.time - last < SLOW_EVERY) continue;
    slow.push({ start: Math.max(0, p.m.time - 0.05), end: Math.min(duration, p.m.end + 0.2), rate: SLOW_RATE });
    last = p.m.time;
  }
  return { shots, slow, highlights };
};

/** The moment going on at `time`, or none. */
export const momentAt = (moments: readonly Moment[], time: number): Moment | undefined => moments.find((m) => time > m.time - AROUND && time < m.end + AROUND);

/** Where to start watching to see the next moment after `time`; back to the first one after the last. */
export const nextMoment = (moments: readonly Moment[], time: number): number | null => {
  const next = moments.find((m) => m.time - LEAD > time + 0.1) ?? moments[0];
  return next ? Math.max(0, next.time - LEAD) : null;
};

/** Index of the shot showing at `time`. */
export const shotAt = (shots: readonly Shot[], time: number): number => {
  for (let i = shots.length - 1; i >= 0; i--) if (time >= (shots[i] as Shot).start) return i;
  return 0;
};

/** Playback rate at `time`: below 1 inside a slow-motion segment, eased at both ends. */
export const rateAt = (slow: readonly SlowSegment[], time: number): number => {
  for (const s of slow) {
    if (time < s.start || time > s.end) continue;
    const edge = Math.min(1, (time - s.start) / 0.12, (s.end - time) / 0.12);
    return 1 + (s.rate - 1) * Math.max(0, edge);
  }
  return 1;
};
