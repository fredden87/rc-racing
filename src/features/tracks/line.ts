/** The centre line of a layout: a smooth closed curve through its nodes, sampled finely. */
import { clamp, lerp, wrap } from '@/shared';
import { surfaceIndex } from '@/features/surfaces';
import type { TrackDef, TrackFeature } from './types';

const STEP = 0.1;

/** Reads a closed row of numbers. */
export const at = (a: ArrayLike<number>, i: number): number => a[((i % a.length) + a.length) % a.length] ?? 0;

const catmull = (a: number, b: number, c: number, d: number, t: number): number => {
  const t2 = t * t;
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t2 * t);
};

/** Slope through a node that never overshoots its neighbours. */
const slopeAt = (before: number, after: number): number => (before * after > 0 ? (2 * before * after) / (before + after) : 0);

/** Height from node b to node c: a steady climb through several nodes stays steady instead of stepping. */
const climb = (a: number, b: number, c: number, d: number, t: number): number => {
  const m0 = slopeAt(b - a, c - b);
  const m1 = slopeAt(c - b, d - c);
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c + (t3 - t2) * m1;
};

export interface Line {
  readonly n: number;
  readonly step: number;
  readonly length: number;
  readonly x: Float64Array;
  readonly z: Float64Array;
  readonly y: Float64Array;
  readonly tx: Float64Array;
  readonly tz: Float64Array;
  readonly half: Float64Array;
  readonly k: Float64Array;
  readonly surface: Uint8Array;
  /** Distance of a node position such as 3.5. */
  nodeS(node: number): number;
  /** The other way round: the node position at a distance. */
  nodeAt(s: number): number;
}

export const layLine = (def: TrackDef): Line => {
  const nodes = def.nodes;
  const count = nodes.length;
  const node = (i: number) => nodes[wrap(i, count)] ?? { x: 0, z: 0 };
  const fine: { x: number; z: number; u: number; s: number }[] = [];
  let s = 0;
  const SUB = 64;
  for (let i = 0; i <= count * SUB; i++) {
    const u = i / SUB;
    const k = Math.min(Math.floor(u), count - 1);
    const t = u - k;
    const [a, b, c, d] = [node(k - 1), node(k), node(k + 1), node(k + 2)];
    const x = catmull(a.x, b.x, c.x, d.x, t);
    const z = catmull(a.z, b.z, c.z, d.z, t);
    const last = fine[fine.length - 1];
    if (last) s += Math.hypot(x - last.x, z - last.z);
    fine.push({ x, z, u, s });
  }
  const length = s;
  const n = Math.round(length / STEP);
  const step = length / n;
  const mk = (): Float64Array => new Float64Array(n);
  const line = { x: mk(), z: mk(), y: mk(), tx: mk(), tz: mk(), half: mk(), k: mk(), surface: new Uint8Array(n) };
  let j = 0;
  for (let i = 0; i < n; i++) {
    const want = i * step;
    while ((fine[j + 1]?.s ?? Infinity) < want) j++;
    const p = fine[j] as (typeof fine)[number];
    const q = fine[j + 1] ?? p;
    const t = q.s > p.s ? (want - p.s) / (q.s - p.s) : 0;
    line.x[i] = lerp(p.x, q.x, t);
    line.z[i] = lerp(p.z, q.z, t);
    const u = lerp(p.u, q.u, t);
    const k = Math.min(Math.floor(u), count - 1);
    const f = u - k;
    const e = f * f * (3 - 2 * f);
    line.y[i] = climb(node(k - 1).y ?? 0, node(k).y ?? 0, node(k + 1).y ?? 0, node(k + 2).y ?? 0, f);
    line.half[i] = lerp(node(k).width ?? def.width, node(k + 1).width ?? def.width, e) / 2;
    line.surface[i] = surfaceIndex(node(k).surface ?? def.surface);
  }
  for (let i = 0; i < n; i++) {
    const dx = at(line.x, i + 1) - at(line.x, i - 1);
    const dz = at(line.z, i + 1) - at(line.z, i - 1);
    const l = Math.hypot(dx, dz);
    line.tx[i] = dx / l;
    line.tz[i] = dz / l;
  }
  for (let i = 0; i < n; i++) {
    const a = 3;
    const cr = at(line.tz, i - a) * at(line.tx, i + a) - at(line.tx, i - a) * at(line.tz, i + a);
    line.k[i] = Math.asin(clamp(cr, -1, 1)) / (2 * a * step);
  }
  return {
    n,
    step,
    length,
    ...line,
    nodeS: (u) => {
      const w = wrap(u, count) * SUB;
      const i = Math.floor(w);
      return lerp(fine[i]?.s ?? 0, fine[i + 1]?.s ?? length, w - i);
    },
    nodeAt: (d) => {
      const want = wrap(d, length);
      let low = 0;
      let high = fine.length - 1;
      while (high - low > 1) {
        const middle = (low + high) >> 1;
        if ((fine[middle]?.s ?? 0) <= want) low = middle;
        else high = middle;
      }
      const from = fine[low]?.s ?? 0;
      const to = fine[high]?.s ?? length;
      return (low + (to > from ? (want - from) / (to - from) : 0)) / SUB;
    },
  };
};

/** Where each jump and set of rollers begins along the lap and how far it runs, in metres. */
export const featureSpans = (def: TrackDef): { readonly kind: TrackFeature['kind']; readonly from: number; readonly length: number }[] => {
  const line = layLine(def);
  return def.features.flatMap((f) => {
    if (f.kind === 'berm' || f.kind === 'bank') return [];
    const length =
      f.kind === 'tabletop' ? f.up + f.flat + f.down : f.kind === 'double' ? f.up + f.gap + f.down : f.kind === 'kicker' ? f.up + 0.25 : f.count * f.spacing;
    return [{ kind: f.kind, from: line.nodeS(f.at), length }];
  });
};
