/**
 * Layouts of the player's own. A design is only the way the track runs, its jumps and the ground it is laid on;
 * where the start, the pits, the drivers' stand and the banks go is worked out here, as a club would.
 */
import { clamp, wrap } from '@/shared';
import type { SurfaceId } from '@/features/surfaces';
import { TRACKS } from './catalog';
import type { Line } from './line';
import { featureSpans, layLine } from './line';
import type { TrackDef, TrackFeature, TrackNode } from './types';

export type ObstacleKind = 'tabletop' | 'double' | 'kicker' | 'rollers';
export interface DesignPoint {
  readonly x: number;
  readonly z: number;
}
export interface TrackDesign {
  readonly id: string;
  readonly name: string;
  /** The track of the catalog whose ground it is laid on. */
  readonly ground: string;
  readonly points: readonly DesignPoint[];
  /** `at` counts points: 3.5 lies halfway between the points 3 and 4. */
  readonly obstacles: readonly { readonly kind: ObstacleKind; readonly at: number }[];
  /** Where the start line should be, counted in points as well. It goes to the nearest straight that is long enough; without it, to the longest. */
  readonly start?: number;
}
/** Something that keeps a design from being raced, and where. */
export interface DesignFault {
  readonly text: string;
  readonly at: DesignPoint | null;
}
/** What a layout is like, for the drawing board. `def` can only be built without faults. */
export interface Survey {
  readonly def: TrackDef;
  readonly length: number;
  readonly faults: readonly DesignFault[];
  /** Jumps the club builds lower than usual, as a bend comes soon after a fast straight. */
  readonly lowered: number;
  readonly sketch: Sketch;
}
/** What to draw of a design, everything where it was drawn. */
export interface Sketch {
  /** The centre line in the direction of travel. */
  readonly line: readonly DesignPoint[];
  readonly start: DesignPoint & { readonly tx: number; readonly tz: number };
  readonly pit: readonly DesignPoint[];
  readonly stand: DesignPoint;
  /** The middle of the track under each obstacle of the design, from its beginning to its end. */
  readonly obstacles: readonly (readonly DesignPoint[])[];
  /** The place on the track nearest to a point, counted in points of the design, and how far it is. */
  nearest(p: DesignPoint): { readonly at: number; readonly away: number };
}

export const DESIGN_LIMITS = { points: [6, 48], length: [90, 200], wide: 46, deep: 34, obstacles: 6 } as const;
/** The sharpest bend a car gets round, 1/m, and as good as straight. */
const TIGHTEST = 0.85;
const STRAIGHT = 0.08;
/** The start line needs room for the grid behind it and for the first metres. */
const SHORTEST_STRAIGHT = 12;
/** Metres of ground between two parts of the track, from edge to edge, and what the pits need beside them. */
const APART = 0.9;
const PIT_ROOM = 2.9;
/** Metres in front of the straight where the drivers stand. */
const STAND = 9;

/** How high the outside of a bend is banked on each surface. */
const BANKS: Partial<Record<SurfaceId, number>> = { clay: 0.26, gravel: 0.24, turf: 0.16, grass: 0.14, carpet: 0.06, snow: 0.2 };

const groundOf = (id: string): TrackDef => TRACKS.find((t) => t.id === id) ?? (TRACKS[0] as TrackDef);

const obstacle = (kind: ObstacleKind, at: number, ground: TrackDef): TrackFeature => {
  // Carpet is for low cars: everything on it is about half the size.
  const small = ground.surface === 'carpet';
  const k = small ? 0.55 : 1;
  const earth = ground.surface === 'clay' || ground.surface === 'gravel' || ground.surface === 'snow';
  const cover = earth ? {} : { surface: 'wood' as const };
  if (kind === 'tabletop') return { kind, at, up: 1.7 * k, flat: 2.1 * k, down: 2.1 * k, height: small ? 0.13 : earth ? 0.36 : 0.3, ...cover };
  if (kind === 'double') return { kind, at, up: 1.2 * k, gap: 1.4 * k, down: 1.6 * k, height: small ? 0.09 : 0.18, ...cover };
  if (kind === 'kicker') return { kind, at, up: small ? 0.8 : 0.9, height: small ? 0.07 : 0.1, ...cover };
  return { kind, at, count: 4, spacing: small ? 0.85 : 1.1, height: small ? 0.045 : 0.07 };
};

/** The highest bank for each metre it is long: a steeper end is a ramp that throws the car off the bend. */
const BANK_RISE = 0.035;
/** Speed at which a quick car comes out of a bend and flat out, m/s, and how it gathers speed in between, m/s2. */
const OUT_OF_BEND = 5;
const FLAT_OUT = 16;
const PULL = 8;
/** A car lands at this share of the distance a stone would fly: the springs swallow the rest of the ramp. */
const FLIGHT = 0.55;
/** Seconds on the ground a driver needs between the landing and the next bend. */
const SETTLE = 0.25;
/** The lip of a ramp is steeper than the whole of it. */
const LIP = 1.65;
/** Sharper than this is a bend, 1/m, in which nobody can land. A jump is lowered to this share at most, or it is none. */
const NO_LANDING = 0.2;
const LOWEST = 0.35;

/** Builds a jump no higher than the ground behind it allows: at the end of a fast straight cars would fly on into the bend. */
const levelled = (f: TrackFeature, line: Line): TrackFeature => {
  if (f.kind === 'rollers' || f.kind === 'berm' || f.kind === 'bank') return f;
  const lip = line.nodeS(f.at) + f.up;
  const clear = (way: 1 | -1): number => {
    let d = 0;
    while (d < line.length && Math.abs(k(line, lip + way * d)) < NO_LANDING) d += line.step;
    return d;
  };
  const speed = Math.min(FLAT_OUT, Math.sqrt(OUT_OF_BEND ** 2 + 2 * PULL * clear(-1)));
  const flight = (FLIGHT * 2 * LIP * f.height * speed ** 2) / (f.up * 9.81);
  const share = Math.max(LOWEST, (clear(1) - SETTLE * speed) / flight);
  return share >= 1 ? f : { ...f, height: Math.round(f.height * share * 1000) / 1000 };
};

const k = (line: Line, s: number): number => line.k[wrap(Math.round(s / line.step), line.n)] ?? 0;

interface Straight {
  readonly from: number;
  readonly length: number;
}
/** The stretches without a bend. */
const straights = (line: Line): Straight[] => {
  const out: Straight[] = [];
  let first = 0;
  while (first < line.n && Math.abs(line.k[first] ?? 0) <= STRAIGHT) first++;
  let run = 0;
  for (let i = 1; i <= line.n; i++) {
    if (Math.abs(line.k[(first + i) % line.n] ?? 0) <= STRAIGHT) run++;
    else if (run > 0) {
      out.push({ from: wrap(first + i - run, line.n) * line.step, length: run * line.step });
      run = 0;
    }
  }
  return out;
};
/** Where a race starts: the straight chosen, or the nearest one with room for the grid, or the longest. */
const startStraight = (line: Line, chosen: number | null): Straight => {
  const all = straights(line).sort((a, b) => b.length - a.length);
  const away = (s: Straight, d: number): number => (wrap(d - s.from, line.length) <= s.length ? 0 : Math.min(wrap(s.from - d, line.length), wrap(d - s.from - s.length, line.length)));
  const fit = chosen === null ? [] : all.filter((s) => s.length >= SHORTEST_STRAIGHT).sort((a, b) => away(a, chosen) - away(b, chosen));
  return fit[0] ?? all[0] ?? { from: 0, length: 0 };
};

/** Bends sharp and long enough to be banked, from their beginning to their end. */
const bends = (line: Line): { from: number; to: number }[] => {
  const out: { from: number; to: number }[] = [];
  const sharp = (i: number): number => (Math.abs(line.k[wrap(i, line.n)] ?? 0) > 0.2 ? Math.sign(line.k[wrap(i, line.n)] ?? 0) : 0);
  let first = 0;
  while (first < line.n && sharp(first) !== 0) first++;
  let since = -1;
  let turn = 0;
  for (let i = 1; i <= line.n; i++) {
    const now = i === line.n ? 0 : sharp(first + i);
    if (now === turn) continue;
    if (turn !== 0 && (i - since) * line.step > 2.2) out.push({ from: (first + since) * line.step - 0.6, to: (first + i) * line.step + 0.6 });
    since = i;
    turn = now;
  }
  return out;
};

/** Races run clockwise: with z towards the viewer the area is positive then. */
const clockwise = (points: readonly DesignPoint[]): boolean =>
  points.reduce((sum, a, i) => {
    const b = points[(i + 1) % points.length] ?? a;
    return sum + a.x * b.z - b.x * a.z;
  }, 0) > 0;

/** The same layout drawn the other way round. */
const turned = (d: TrackDesign): TrackDesign => {
  const last = d.points.length - 1;
  return { ...d, points: [...d.points].reverse(), obstacles: d.obstacles.map((o) => ({ ...o, at: wrap(last - o.at, d.points.length) })), ...(d.start === undefined ? {} : { start: wrap(last - d.start, d.points.length) }) };
};

const seedOf = (id: string): number => {
  let n = 17;
  for (const c of id) n = (n * 31 + (c.codePointAt(0) ?? 0)) % 9973;
  return n + 200;
};

/** Raise this when the same drawing is built another way: laps on the old track are no laps on the new one. */
const BUILT = 2;

/** Short, and another one after every change to the track itself. */
const shapeOf = ({ ground, points, obstacles, start }: TrackDesign): string => {
  const text = JSON.stringify([BUILT, ground, points.map((p) => [p.x, p.z]), obstacles.map((o) => [o.kind, o.at]), ...(start === undefined ? [] : [start])]);
  let a = 2166136261;
  let b = 5381;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 16777619) >>> 0;
    b = (Math.imul(b, 33) + text.charCodeAt(i)) >>> 0;
  }
  return `${a.toString(36)}-${b.toString(36)}`;
};

/** Everything a race needs of a design, and what is wrong with it. */
export const survey = (drawn: TrackDesign): Survey => {
  const design = clockwise(drawn.points) ? drawn : turned(drawn);
  const ground = groundOf(design.ground);
  // A layout is drawn as it is; what the track of the catalog has besides its ground stays there.
  const plain: TrackDef = { ...ground, nodes: design.points, features: [] };
  const line = layLine(plain);
  const { length } = line;
  const usual = design.obstacles.map((o) => obstacle(o.kind, o.at, ground));
  const features = usual.map((f) => levelled(f, line));
  const lowered = features.filter((f, n) => f !== usual[n]).length;
  const wish = design.start === undefined ? null : line.nodeS(design.start);
  const straight = startStraight(line, wish);
  const middle = straight.from + straight.length / 2;
  const i = Math.round(middle / line.step) % line.n;
  // Turned so that the start straight runs along x with the drivers in front of it, like on every other ground.
  const c = line.tx[i] ?? 1;
  const s = line.tz[i] ?? 0;
  const ox = line.x[i] ?? 0;
  const oz = line.z[i] ?? 0;
  const nodes = design.points.map((p): TrackNode => ({ x: (p.x - ox) * c + (p.z - oz) * s, z: -(p.x - ox) * s + (p.z - oz) * c }));
  const top = Math.min(...nodes.map((n) => n.z));
  const xs = nodes.map((n) => n.x);
  const zs = nodes.map((n) => n.z);
  const pitLength = clamp(straight.length + 1, 15.5, 24);
  // Room for the grid behind the line and for the first metres in front of it.
  const into = wish === null || wrap(wish - straight.from + 2, length) > straight.length + 4 ? straight.length * 0.58 : wrap(wish - straight.from + 2, length) - 2;
  const start = straight.from + Math.max(5.7, Math.min(straight.length - 4.2, into));
  const bank = BANKS[ground.surface] ?? 0;
  const laps = (metres: number, least: number): number => Math.max(least, Math.round(metres / length));
  const def: TrackDef = {
    id: design.id,
    name: design.name,
    place: `Your own layout at ${ground.name}`,
    blurb: `${Math.round(length)} m laid out by you${features.length > 0 ? `, with ${features.length} ${features.length === 1 ? 'obstacle' : 'obstacles'}` : ''}.`,
    venue: ground.venue,
    surface: ground.surface,
    outside: ground.outside,
    width: Math.max(3, ground.width),
    edge: ground.edge,
    nodes,
    features: [...features, ...(bank > 0 ? bends(line).map((b): TrackFeature => ({ kind: 'berm', at: line.nodeAt(b.from), to: line.nodeAt(b.to), height: Math.min(bank, BANK_RISE * (b.to - b.from)) })) : [])],
    terrain: ground.terrain,
    pit: { at: line.nodeAt(middle - pitLength / 2), to: line.nodeAt(middle + pitLength / 2), side: 1 },
    start: line.nodeAt(start),
    stand: { x: 0, z: top - STAND, height: 2.3 },
    times: ground.times,
    laps: { short: laps(950, 4), normal: laps(1800, 8), long: laps(3600, 20) },
    draw: ground.draw,
    seed: seedOf(design.id),
    shape: shapeOf(drawn),
  };

  const faults: DesignFault[] = [];
  const spot = (d: number): DesignPoint => {
    const q = wrap(Math.round(d / line.step), line.n);
    return { x: line.x[q] ?? 0, z: line.z[q] ?? 0 };
  };
  const fault = (text: string, d: number | null = null): void => {
    faults.push({ text, at: d === null ? null : spot(d) });
  };
  const [shortest, longest] = DESIGN_LIMITS.length;
  if (length < shortest) fault(`A lap of ${Math.round(length)} m is too short: ${shortest} m at least.`);
  if (length > longest) fault(`A lap of ${Math.round(length)} m is too long: ${longest} m at most.`);
  if (Math.max(...xs) - Math.min(...xs) > DESIGN_LIMITS.wide || Math.max(...zs) - Math.min(...zs) > DESIGN_LIMITS.deep)
    fault('It takes up too much ground: the drivers could not see their cars from the stand.');
  if (straight.length < SHORTEST_STRAIGHT) fault(`The longest straight is ${straight.length.toFixed(0)} m. The start and the pits need ${SHORTEST_STRAIGHT} m without a bend.`, middle);

  // One fault for each bend, at its sharpest point.
  for (let d = 0, worst = 0, where = 0; d < length + 0.3; d += 0.3) {
    const bend = d < length ? Math.abs(k(line, d)) : 0;
    if (bend > TIGHTEST && bend > worst) {
      worst = bend;
      where = d;
    } else if (bend <= TIGHTEST && worst > 0) {
      fault('This bend is too tight.', where);
      worst = 0;
    }
  }

  // Parts of the track that come too close, with the pits taking their room beside the straight.
  const step = 0.6;
  const count = Math.floor(length / step);
  const points = Array.from({ length: count }, (_, n) => ({ ...spot(n * step), s: n * step }));
  const pitFrom = middle - pitLength / 2;
  const crowded: number[] = [];
  for (let a = 0; a < count; a++)
    for (let b = a + 1; b < count; b++) {
      const p = points[a] as (typeof points)[number];
      const q = points[b] as (typeof points)[number];
      const gap = Math.hypot(p.x - q.x, p.z - q.z);
      const along = Math.min(q.s - p.s, length - (q.s - p.s));
      // Neighbours round a corner are the same lane, not two lanes.
      if (along < 7 || along < 1.8 * gap + 2.5) continue;
      const beside = [p, q].some((v, n) => {
        const other = n === 0 ? q : p;
        const m = wrap(Math.round(v.s / line.step), line.n);
        // The pits lie on the left, where the drivers stand.
        const left = (other.x - v.x) * (line.tz[m] ?? 0) - (other.z - v.z) * (line.tx[m] ?? 0);
        return wrap(v.s - pitFrom, length) < pitLength && left > 0;
      });
      if (gap < def.width + APART + (beside ? PIT_ROOM : 0) && !crowded.some((s0) => Math.abs(wrap(s0 - p.s + length / 2, length) - length / 2) < 8)) {
        crowded.push(p.s);
        fault(beside ? 'This is too close to the pits.' : 'Two parts of the track are too close together here.', p.s);
      }
    }

  if (features.length > DESIGN_LIMITS.obstacles) fault(`${features.length} obstacles are too many: ${DESIGN_LIMITS.obstacles} at most.`);
  const spans = featureSpans({ ...def, features }).sort((a, b) => a.from - b.from);
  spans.forEach((span, n) => {
    const next = spans[(n + 1) % spans.length];
    const flat = span.kind === 'rollers' ? 0.5 : 2.6;
    const busy = (d: number): boolean => wrap(d - span.from, length) < span.length + 1.2 || wrap(span.from - d, length) < 1.2;
    const onStraight = wrap(span.from - straight.from, length) < straight.length || wrap(span.from + span.length + flat - straight.from, length) < straight.length;
    if (onStraight || busy(pitFrom) || busy(pitFrom + pitLength)) return fault('Nothing to jump on the start straight or where cars leave for the pits.', span.from);
    if (next && next !== span && wrap(next.from - span.from, length) < span.length + (span.kind === 'rollers' ? 0.8 : 2)) return fault('These two obstacles are too close together.', next.from);
    for (let d = -1; d < span.length + flat; d += 0.4) if (Math.abs(k(line, span.from + d)) > 0.22) return fault('A jump needs a straight run and a straight landing.', span.from + span.length / 2);
  });

  const stretch = (from: number, metres: number): DesignPoint[] => Array.from({ length: Math.max(2, Math.ceil(metres / 0.3) + 1) }, (_, n, all = Math.max(1, Math.ceil(metres / 0.3))) => spot(from + (n / all) * metres));
  const q = wrap(Math.round(start / line.step), line.n);
  const away = top - STAND;
  const sketch: Sketch = {
    line: stretch(0, length).slice(0, -1),
    start: { ...spot(start), tx: line.tx[q] ?? 1, tz: line.tz[q] ?? 0 },
    pit: Array.from({ length: Math.ceil(pitLength / 0.5) + 1 }, (_, n, all = Math.ceil(pitLength / 0.5)) => {
      const m = wrap(Math.round((pitFrom + (n / all) * pitLength) / line.step), line.n);
      const out = (def.width / 2 + 1.3) * clamp(Math.min(n, all - n) / (all * 0.22), 0, 1);
      return { x: (line.x[m] ?? 0) + (line.tz[m] ?? 0) * out, z: (line.z[m] ?? 0) - (line.tx[m] ?? 0) * out };
    }),
    stand: { x: ox - away * s, z: oz + away * c },
    obstacles: featureSpans({ ...def, features }).map((span) => stretch(span.from, span.length)),
    nearest: (p) => {
      let best = 0;
      let least = Infinity;
      for (let n = 0; n < line.n; n++) {
        const d = Math.hypot((line.x[n] ?? 0) - p.x, (line.z[n] ?? 0) - p.z);
        if (d < least) {
          least = d;
          best = n;
        }
      }
      const at = line.nodeAt(best * line.step);
      return { at: design === drawn ? at : wrap(drawn.points.length - 1 - at, drawn.points.length), away: least };
    },
  };
  return { def, length, faults, lowered, sketch };
};

/** Where another obstacle fits: the middle of the longest stretch that takes it, or null when there is none. */
export const roomFor = (design: TrackDesign, kind: ObstacleKind): number | null => {
  const n = design.points.length;
  const had = survey(design).faults.length;
  const every = n * 4;
  const fits = Array.from({ length: every }, (_, i) => survey({ ...design, obstacles: [...design.obstacles, { kind, at: i / 4 }] }).faults.length <= had);
  let best: { readonly from: number; readonly count: number } | null = null;
  for (let i = 0; i < every; i++) {
    if (!fits[i] || (fits[wrap(i - 1, every)] && !fits.every(Boolean))) continue;
    let count = 1;
    while (count < every && fits[(i + count) % every]) count++;
    if (!best || count > best.count) best = { from: i, count };
  }
  return best && wrap((best.from + Math.floor((best.count - 1) / 2)) / 4, n);
};
