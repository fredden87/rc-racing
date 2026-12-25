/** Layouts drawn for the player: a few kinds of track, each with its own chances. */
import type { Rng } from '@/shared';
import { createRng } from '@/shared';
import type { DesignPoint, ObstacleKind, TrackDesign } from './design';
import { survey } from './design';

/** Puts points down one after the other, each up to `loose` metres off its place. The first five are the straight in front. */
type Family = (rng: Rng, pen: { add(x: number, z: number, loose?: number): void }) => void;

/** The infield in folds that run away from the drivers. */
const folds: Family = (rng, { add }) => {
  const half = rng.range(8, 15);
  const lanes = rng.next() < 0.15 ? 2 : 4;
  const span = half * 2 + rng.range(5, 8);
  const gap = span / (lanes - 1);
  for (let i = 0; i <= 4; i++) add(-half + (half * i) / 2, 0);
  let from = 4;
  for (let lane = 0; lane < lanes; lane++) {
    const x = span / 2 - lane * gap;
    const down = lane % 2 === 0;
    const last = lane === lanes - 1;
    // Two lanes go out and back round a long loop, which gets a kink in the middle.
    const to = down ? rng.range(13, 24) : last ? 4 : rng.range(6.4, 9);
    const mid = (from + to) / 2;
    add(x, from + (down ? 0.5 : -0.5), 0.3);
    add(x, mid, 1.3);
    if (last) add(x, to, 0.2);
    else {
      add(x, to, 0.4);
      if (lanes === 2) {
        add(x - gap * 0.25, to + rng.range(2, 4), 0.8);
        add(x - gap * 0.5, to + rng.range(-5, 3), 0.8);
        add(x - gap * 0.75, to + rng.range(1, 4), 0.8);
      } else add(x - gap / 2, to + (down ? 1 : -1) * Math.min(3.4, gap * 0.42), 0.3);
    }
    from = to;
  }
};

/** Out along the edge and home in a long S, with the lanes side by side in front of the drivers. */
const sweeps: Family = (rng, { add }) => {
  const half = rng.range(10, 13);
  const gap = rng.range(5.8, 7);
  const top = gap * 3;
  const left = -half + 1;
  /** Round a hairpin between two lanes: out to one side and back. */
  const hairpin = (x: number, z: number, side: 1 | -1, up: 1 | -1): void => {
    add(x + side * gap * 0.43, z + up * gap * 0.25);
    add(x + side * gap * 0.43, z - up * gap * 0.25);
  };
  for (let i = 0; i <= 4; i++) add(-half + (half * i) / 2, 0);
  add(half + 2.8, 1.2);
  add(half + 4, 4);
  add(half + 4 + rng.range(-1.6, 1.2), top / 2, 0.6);
  add(half + 4, top - 4);
  add(half + 2.8, top - 1.2);
  add(half - 0.5, top);
  add(rng.range(-0.2, 0.2) * half, top + rng.range(-1.2, 2));
  add(left + 3.4, top);
  add(left, top);
  hairpin(left, gap * 2.5, -1, 1);
  const reach = rng.range(0.1, 0.55) * half;
  add(left, gap * 2);
  add((left + reach) / 2, gap * 2 + rng.range(-0.4, 0.4));
  add(reach, gap * 2);
  hairpin(reach, gap * 1.5, 1, 1);
  add(reach, gap);
  add((reach - half) / 2, gap + rng.range(-0.4, 0.4));
  add(-half, gap);
  hairpin(-half, gap * 0.5, -1, 1);
};

/** Once round the ground, with a deep bay in the far side that comes in towards the drivers. */
const bay: Family = (rng, { add }) => {
  const half = rng.range(10.5, 13);
  for (let i = 0; i <= 4; i++) add(-half + (half * i) / 2, 0);
  const wide = half + rng.range(4.5, 6);
  const deep = rng.range(20, 25);
  const at = rng.range(-0.35, 0.35) * half;
  const mouth = rng.range(4, 5.5);
  const low = rng.range(6.5, 10);
  add(wide, 5, 0.6);
  add(wide + 0.8, deep * 0.5, 0.8);
  add(wide - 1, deep * 0.82, 0.8);
  add((wide + at + mouth) / 2, deep + 0.5, 0.7);
  add(at + mouth, deep * 0.8, 0.5);
  add(at + mouth * 0.8, (deep * 0.8 + low) / 2 + 1, 0.5);
  add(at, low, 0.4);
  add(at - mouth * 0.8, (deep * 0.8 + low) / 2 + 1, 0.5);
  add(at - mouth, deep * 0.8, 0.5);
  add((at - mouth - wide) / 2, deep + rng.range(-3, 1), 0.7);
  add(-wide + 1, deep * 0.75, 0.8);
  add(-wide - 0.5, deep * 0.45, 0.8);
  add(-wide + 0.6, 4.5, 0.6);
};

/** A corner of the ground each: long legs with a chicane in one of them. */
const angles: Family = (rng, { add }) => {
  const half = rng.range(10.5, 13);
  for (let i = 0; i <= 4; i++) add(-half + (half * i) / 2, 0);
  const wide = half + rng.range(5, 8);
  const deep = rng.range(21, 26);
  const peak = rng.range(0.1, 0.6) * half;
  const kink = rng.range(1.6, 2.6);
  add(wide, 4.4, 0.5);
  add(wide - 1, 9, 0.6);
  add(peak + (wide - peak) * 0.55, deep * 0.62, 0.6);
  add(peak + 2.4, deep - 1.5, 0.5);
  add(peak - 1.4, deep, 0.5);
  add(peak - 4.6, deep - 3.6, 0.4);
  add(peak - 5.4, deep - 7.6, 0.4);
  add(peak - 8.6, deep - 10 + kink, 0.4);
  add(-wide + 4.4, deep - 8.4 + kink, 0.5);
  add(-wide + 0.6, deep - 9, 0.5);
  add(-wide, 4.6, 0.5);
};
/** Rounds a sketch off, all but the straight in front: the first five points. */
const ease = (points: readonly DesignPoint[], times: number): DesignPoint[] => {
  let now = [...points];
  for (let n = 0; n < times; n++)
    now = now.map((p, i) => {
      const a = now[i - 1];
      const b = now[(i + 1) % now.length];
      if (i < 5 || !a || !b) return p;
      return { x: p.x + ((a.x + b.x) / 2 - p.x) * 0.3, z: p.z + ((a.z + b.z) / 2 - p.z) * 0.3 };
    });
  return now;
};
/** The kinds of layout, and how much each is rounded off. */
const FAMILIES: readonly { readonly lay: Family; readonly rounds: number }[] = [{ lay: folds, rounds: 1 }, { lay: sweeps, rounds: 0 }, { lay: sweeps, rounds: 0 }, { lay: bay, rounds: 3 }, { lay: angles, rounds: 1 }];

/** Fits a new layout somebody could have drawn on this ground: a straight along the drivers and something of an infield. */
export const drawLayout = (id: string, name: string, ground: string, seed: number): TrackDesign => {
  const rng = createRng(seed);
  let found: TrackDesign | null = null;
  const family = rng.pick(FAMILIES);
  const turn = rng.next() < 0.5;
  for (let attempt = 0; attempt < 400; attempt++) {
    const sketched: DesignPoint[] = [];
    family.lay(rng, { add: (x, z, loose = 0) => sketched.push({ x: x + rng.range(-loose, loose), z: z + rng.range(-loose, loose) }) });
    let points = ease(sketched, family.rounds).map((p) => ({ x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100 }));
    // Seen in a mirror it is another track, still clockwise when the order is turned too.
    if (turn) points = points.reverse().map((p) => ({ x: p.x === 0 ? 0 : -p.x, z: p.z }));
    // The start goes on the straight in front, also when there is a longer one at the side.
    const front = points.findIndex((p) => p.x === 0 && p.z === 0);
    const plain: TrackDesign = { id, name, ground, points, obstacles: [], start: front };
    const { faults, sketch } = survey(plain);
    if (faults.length > 0 || sketch.start.tx < 0.95) continue;
    found = plain;
    // Whatever is straight enough gets something to jump.
    const kinds: readonly ObstacleKind[] = ['tabletop', 'double', 'rollers', 'kicker'];
    for (let n = 0, wanted = rng.int(3, 4); n < 40 && found.obstacles.length < wanted; n++) {
      const next: TrackDesign = { ...found, obstacles: [...found.obstacles, { kind: kinds[(found.obstacles.length + seed) % 4] ?? 'kicker', at: Math.round(rng.range(0, points.length) * 100) / 100 }] };
      if (survey(next).faults.length === 0) found = next;
    }
    if (found.obstacles.length >= 2) return found;
  }
  if (found) return found;
  // Never seen, but a plain oval always fits.
  const oval = Array.from({ length: 16 }, (_, i) => ({ x: Math.round(20 * Math.cos((i / 8) * Math.PI) * 100) / 100, z: Math.round(8 * Math.sin((i / 8) * Math.PI) * 100) / 100 }));
  return { id, name, ground, points: oval, obstacles: [] };
};
