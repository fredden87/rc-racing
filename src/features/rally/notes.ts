/** Pace notes: what a friend with the plan of the track in hand reads out to a driver who cannot see round the next bend. */
import { wrap, wrapAngle } from '@/shared';
import type { LinePoint, Track } from '@/features/tracks';
import { surfaceAt } from '@/features/surfaces';

export interface Note {
  readonly kind: 'bend' | 'jump' | 'rollers' | 'ground';
  /** Metres after the start line, and how long it goes on. */
  readonly at: number;
  readonly length: number;
  /** Bends: 1 to the left, -1 to the right, 0 for everything else. */
  readonly side: 1 | -1 | 0;
  /** Bends: 0 for a hairpin, 1 for the slowest gear up to 6 for flat out. */
  readonly grade: number;
  readonly long: boolean;
  /** Tighter at the end than it looks at the beginning. */
  readonly tightens: boolean;
  /** Follows so soon after the one before that both are read in one breath. */
  readonly linked: boolean;
  /** Without the "into" of a linked note. */
  readonly text: string;
}

const STEP = 0.25;
/** The line is measured over this far to both sides, m. */
const REACH = 0.6;
/** Less curvature than this is straight on, 1/m. */
const BENT = 0.09;
/** Pieces of one bend may be this far apart, m, and less than this much of a turn is no bend, rad. */
const APART = 1.3;
const LEAST = 0.27;
/** Radii on the fast line, m, that separate the grades 1 to 6. */
const RADII = [1.15, 1.6, 2.4, 3.4, 5] as const;
const HAIRPIN = { radius: 1.45, angle: 2.15 } as const;
const LONG = 12;
const LINK = 3;
/** A landing further away than this is a big jump, m. */
const BIG = 2.2;
/** Ground that is gone again after so many metres is part of a jump, not worth a word. */
const PATCH = 7;
const NUMBERS = ['', 'one', 'two', 'three', 'four', 'five', 'six'] as const;
/** What the ground is called when it changes underfoot. */
const GROUNDS: Readonly<Record<string, string>> = {
  clay: 'onto clay', dirt: 'loose', grass: 'onto grass', carpet: 'onto carpet', asphalt: 'onto asphalt', sand: 'sand', gravel: 'gravel', wood: 'onto boards', turf: 'onto turf', snow: 'onto snow', ice: 'caution, ice', powder: 'deep snow', rock: 'onto rock',
};

const bendText = (side: 1 | -1, grade: number, long: boolean, tightens: boolean): string => {
  const way = side > 0 ? 'left' : 'right';
  return `${grade === 0 ? `hairpin ${way}` : `${long ? 'long ' : ''}${way} ${NUMBERS[grade] ?? ''}`}${tightens ? ', tightens' : ''}`;
};

interface Bend {
  from: number;
  to: number;
  side: 1 | -1;
  curves: number[];
}

/** The notes for one lap, in the order in which they come. */
export const paceNotes = (track: Track): readonly Note[] => {
  const { center, racing, startS, jumps, rollers } = track;
  const { length } = center;
  const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  const after = (s: number): number => wrap(s - startS, length);
  const spot = (s: number): readonly [number, number] => {
    const on = wrap(s, length);
    center.at(on, p);
    const off = racing.offsetAt(on);
    return [p.x + p.tz * off, p.z - p.tx * off];
  };
  const curve = (s: number): number => {
    const [a, b, c] = [spot(s - REACH), spot(s), spot(s + REACH)];
    return wrapAngle(Math.atan2(c[0] - b[0], c[1] - b[1]) - Math.atan2(b[0] - a[0], b[1] - a[1])) / REACH;
  };

  const count = Math.round(length / STEP);
  const pitch = length / count;
  const bends: Bend[] = [];
  for (let i = 0; i < count; i++) {
    const k = curve(startS + i * pitch);
    if (Math.abs(k) < BENT) continue;
    const side = k > 0 ? 1 : -1;
    const last = bends.at(-1);
    if (last?.side === side && i * pitch - last.to < APART) {
      last.to = (i + 1) * pitch;
      last.curves.push(k);
    } else bends.push({ from: i * pitch, to: (i + 1) * pitch, side, curves: [k] });
  }

  type Plain = Omit<Note, 'linked'>;
  const plain = (kind: Note['kind'], at: number, long: number, text: string): Plain => ({ kind, at, length: long, side: 0, grade: 6, long: false, tightens: false, text });
  const notes: Plain[] = bends.flatMap(({ from, to, side, curves }) => {
    const angle = Math.abs(curves.reduce((sum, k) => sum + k, 0)) * pitch;
    if (angle < LEAST) return [];
    const tight = Math.max(...curves.map(Math.abs));
    const radius = 1 / tight;
    const grade = angle > HAIRPIN.angle && radius < HAIRPIN.radius ? 0 : RADII.filter((r) => radius > r).length + 1;
    const long = to - from > LONG;
    const third = Math.ceil(curves.length / 3);
    const early = Math.max(...curves.slice(0, third).map(Math.abs));
    const tightens = grade > 0 && curves.length * pitch > 7 && curves.findIndex((k) => Math.abs(k) === tight) > curves.length * 0.6 && tight > early * 1.4;
    return [{ kind: 'bend' as const, at: from, length: to - from, side, grade, long, tightens, text: bendText(side, grade, long, tightens) }];
  });
  for (const j of jumps) {
    const far = wrap(j.landing - j.takeoff, length);
    notes.push(plain('jump', after(j.takeoff), far, far > BIG ? 'big jump' : 'jump'));
  }
  for (const r of rollers) notes.push(plain('rollers', after(r.from), wrap(r.to - r.from, length), 'rollers'));
  const groundAt = (i: number): number => center.at(wrap(startS + i * pitch, length), p).surface;
  let under = groundAt(0);
  const lasting = Math.round(PATCH / pitch);
  for (let i = 1; i < count; i++) {
    const surface = groundAt(i);
    if (surface === under) continue;
    let end = i + 1;
    while (end < i + lasting && groundAt(end) === surface) end++;
    if (end < i + lasting) continue;
    under = surface;
    notes.push(plain('ground', i * pitch, 0, GROUNDS[surfaceAt(surface).id] ?? ''));
  }
  notes.sort((a, b) => a.at - b.at);
  return notes.map((n, i): Note => {
    const before = notes[i - 1];
    return { ...n, linked: before !== undefined && n.at - (before.at + before.length) < LINK };
  });
};

/** What is read from a note on: itself, and what follows without a pause, two more at the most. */
export const breathFrom = (notes: readonly Note[], from: number): readonly Note[] => {
  let to = from + 1;
  while (to < notes.length && to - from < 3 && notes[to]?.linked) to++;
  return notes.slice(from, to);
};
export const spoken = (breath: readonly Note[]): string => breath.map((n, i) => (i === 0 ? n.text : `${n.kind === 'bend' ? 'into ' : ''}${n.text}`)).join(', ');

/** Seconds before a note at which it is read, on top of the time it takes to say it. */
const AHEAD = 1.5;
const PER_WORD = 0.26;
/** A car that stands still is given this speed, so that the first note is not read at once, m/s. */
const CREEP = 2.5;

export interface Reader {
  /** What to say now, null for nothing. `run` is how far the car has come since the start line, laps and all. */
  read(run: number, speed: number): string | null;
  /** The notes to show, the next one first. A bend stays until the car is through most of it. */
  ahead(run: number, count: number): readonly Note[];
}

export const createReader = (notes: readonly Note[], length: number, laps: number): Reader => {
  /** Every note of the stage with its distance from the start. */
  const all = Array.from({ length: laps }, (_, lap) => notes.map((n) => ({ ...n, linked: n.linked, at: n.at + lap * length }))).flat();
  let next = 0;
  return {
    read: (run, speed) => {
      // Whatever has gone by unread is history.
      while (next < all.length && (all[next]?.at ?? 0) < run) next++;
      const first = all[next];
      if (!first) return null;
      const breath = breathFrom(all, next);
      const text = spoken(breath);
      if (first.at - run > Math.max(CREEP, speed) * (AHEAD + text.split(' ').length * PER_WORD)) return null;
      next += breath.length;
      return text;
    },
    ahead: (run, count) => {
      const from = all.findIndex((n) => n.at + n.length * 0.7 > run);
      return from < 0 ? [] : all.slice(from, from + count);
    },
  };
};
