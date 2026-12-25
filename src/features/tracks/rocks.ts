import type { HeightGrid, Rng } from '@/shared';
import { clamp, createRng, noise2, wrap } from '@/shared';
import { surfaceIndex } from '@/features/surfaces';
import { at } from './line';
import type { Line } from './line';
import type { Course, Gate, TrackDef } from './types';

/** Metres before and after the start line that stay clear, for the car to stand and to end on. */
const CLEAR = 1.3;
/** Grid cells per node of the search for a way through, and how far its idea of the ground is smoothed: about a tyre's footprint. */
const COARSE = 2;
/** Markers stand this far from the middle of a gate, m. A crawler is 0.27 wide. */
const GATE_HALF = 0.27;

interface Rock {
  readonly x: number;
  readonly z: number;
  readonly reach: number;
  /** Planes that cut it out of the block, as height at the middle and slope along x and z. */
  readonly planes: readonly (readonly [number, number, number])[];
}

/** An angular boulder: a tilted top and five to seven steep sides. */
const boulder = (rng: Rng, x: number, z: number, height: number): Rock => {
  const size = rng.range(0.2, 0.52) * (0.7 + height * 1.6);
  const long = rng.range(1, 1.7);
  const turn = rng.range(0, Math.PI);
  const planes: [number, number, number][] = [[height, rng.range(-0.22, 0.22), rng.range(-0.22, 0.22)]];
  const sides = 5 + Math.floor(rng.next() * 3);
  for (let i = 0; i < sides; i++) {
    const a = ((i + rng.range(-0.25, 0.25)) / sides) * Math.PI * 2;
    const steep = rng.range(0.7, 1.9);
    // Distance from the middle at which this side reaches the ground.
    const foot = size * Math.hypot(Math.cos(a - turn) * long, Math.sin(a - turn));
    planes.push([steep * foot, -steep * Math.cos(a), -steep * Math.sin(a)]);
  }
  return { x, z, reach: size * long * 1.5 + 0.1, planes };
};

/** Strews boulders over the course and gives them their surface. */
export const layRocks = (def: TrackDef, line: Line, startS: number, grid: HeightGrid): void => {
  if (!def.crawl) return;
  const { height, cover } = def.crawl;
  const rng = createRng(def.seed * 31 + 7);
  const rock = surfaceIndex('rock');
  const lift = new Float32Array(grid.heights.length);
  const count = Math.round(line.length * def.width * cover * 2.6);
  for (let n = 0; n < count; n++) {
    const s = (n / count) * line.length + rng.range(-0.3, 0.3);
    const i = Math.round(s / line.step);
    const half = at(line.half, i);
    const off = rng.range(-half + 0.1, half - 0.1);
    const clear = Math.abs(wrap(s - startS + line.length / 2, line.length) - line.length / 2);
    if (clear < CLEAR) continue;
    const h = height * rng.range(0.35, 1) * Math.min(1, (clear - CLEAR) / 1.5 + 0.35);
    const r = boulder(rng, at(line.x, i) + at(line.tz, i) * off, at(line.z, i) - at(line.tx, i) * off, h);
    const c0 = Math.max(0, Math.floor((r.x - r.reach - grid.originX) / grid.cell));
    const c1 = Math.min(grid.cols - 1, Math.ceil((r.x + r.reach - grid.originX) / grid.cell));
    const r0 = Math.max(0, Math.floor((r.z - r.reach - grid.originZ) / grid.cell));
    const r1 = Math.min(grid.rows - 1, Math.ceil((r.z + r.reach - grid.originZ) / grid.cell));
    for (let row = r0; row <= r1; row++)
      for (let c = c0; c <= c1; c++) {
        const dx = grid.originX + c * grid.cell - r.x;
        const dz = grid.originZ + row * grid.cell - r.z;
        let up = Infinity;
        for (const [a, b, d] of r.planes) up = Math.min(up, a + b * dx + d * dz);
        const q = row * grid.cols + c;
        if (up > (lift[q] ?? 0)) lift[q] = up;
      }
  }
  for (let q = 0; q < lift.length; q++) {
    const up = lift[q] ?? 0;
    if (up < 0.012) continue;
    const x = (q % grid.cols) * grid.cell;
    const z = Math.floor(q / grid.cols) * grid.cell;
    grid.heights[q] = (grid.heights[q] ?? 0) + up + 0.006 * noise2(x * 4.1, z * 4.1, def.seed) * Math.min(1, up * 20);
    grid.surfaces[q] = rock;
  }
};

/** The ground as a wheel feels it, on every second point of the grid. */
const feel = (grid: HeightGrid): { cols: number; rows: number; cell: number; h: Float32Array } => {
  const cols = Math.floor((grid.cols - 1) / COARSE) + 1;
  const rows = Math.floor((grid.rows - 1) / COARSE) + 1;
  const h = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      let sum = 0;
      for (const dz of [-1, 0, 1]) for (const dx of [-1, 0, 1]) sum += grid.heights[clamp(r * COARSE + dz, 0, grid.rows - 1) * grid.cols + clamp(c * COARSE + dx, 0, grid.cols - 1)] ?? 0;
      h[r * cols + c] = sum / 9;
    }
  return { cols, rows, cell: grid.cell * COARSE, h };
};

/**
 * Looks for a way round the course that a crawler can take, and sets the gates on it: each stands to one side of the course,
 * so that the way through leads over rocks and not round them.
 */
export const layCourse = (def: TrackDef, line: Line, startS: number, grid: HeightGrid): Course | undefined => {
  if (!def.crawl) return undefined;
  const { cols, rows, cell, h } = feel(grid);
  const rng = createRng(def.seed * 17 + 3);
  // Which nodes belong to the course: the car needs its own width inside the edging.
  const on = new Float32Array(cols * rows).fill(-1);
  for (let i = 0; i < line.n; i++) {
    const room = at(line.half, i) - 0.24;
    for (let o = -room; o <= room; o += cell / 2) {
      const c = Math.round((at(line.x, i) + at(line.tz, i) * o - grid.originX) / cell);
      const r = Math.round((at(line.z, i) - at(line.tx, i) * o - grid.originZ) / cell);
      on[r * cols + c] = wrap(i * line.step - startS, line.length);
    }
  }
  /** What it takes to stand on a node: how far it tips the car. */
  const tilt = new Float32Array(cols * rows);
  for (let r = 1; r < rows - 1; r++)
    for (let c = 1; c < cols - 1; c++) {
      const q = r * cols + c;
      const wide = Math.max(Math.abs((h[q - 1] ?? 0) - (h[q + 1] ?? 0)), Math.abs((h[q - cols] ?? 0) - (h[q + cols] ?? 0))) / (2 * cell);
      tilt[q] = wide;
    }
  const nodeAt = (s: number, off: number): number => {
    const i = Math.round(wrap(s + startS, line.length) / line.step);
    const c = Math.round((at(line.x, i) + at(line.tz, i) * off - grid.originX) / cell);
    const r = Math.round((at(line.z, i) - at(line.tx, i) * off - grid.originZ) / cell);
    return r * cols + c;
  };
  const stops: number[] = [nodeAt(-0.4, 0)];
  const { gates: count } = def.crawl;
  const gap = (line.length - 1.6) / count;
  let hand = rng.next() < 0.5 ? 1 : -1;
  for (let g = 0; g < count; g++) {
    let best = -1;
    let least = Infinity;
    for (let tries = 0; tries < 14; tries++) {
      const s = 1.6 + (g + 0.75) * gap + rng.range(-0.18, 0.18) * gap;
      const half = at(line.half, Math.round(wrap(s + startS, line.length) / line.step));
      const q = nodeAt(s, hand * rng.range(0.25, 0.72) * (half - 0.45));
      // Up on a rock where there is one, but not on the edge of it, or the markers would stand crooked.
      const c = (tilt[q] ?? 9) - 1.6 * (h[q] ?? 0);
      if (c < least) [least, best] = [c, q];
    }
    stops.push(best);
    hand = -hand;
  }
  const cost = new Float64Array(cols * rows);
  const from = new Int32Array(cols * rows);
  const done = new Uint8Array(cols * rows);
  const path: number[] = [];
  for (let leg = 0; leg + 1 < stops.length; leg++) {
    const [start, goal] = [stops[leg] ?? 0, stops[leg + 1] ?? 0];
    cost.fill(Infinity);
    from.fill(-1);
    done.fill(0);
    cost[start] = 0;
    // Buckets of a tenth: the costs are small and the grid is, too.
    const buckets: number[][] = [[start]];
    for (let b = 0; b < buckets.length && !done[goal]; b++)
      for (const q of buckets[b] ?? []) {
        if (done[q]) continue;
        done[q] = 1;
        for (let dz = -1; dz <= 1; dz++)
          for (let dx = -1; dx <= 1; dx++) {
            const t = q + dz * cols + dx;
            if (t === q || (on[t] ?? -1) < 0 || done[t]) continue;
            const step = Math.hypot(dx, dz) * cell;
            const steep = Math.abs((h[t] ?? 0) - (h[q] ?? 0)) / step;
            const price = (cost[q] ?? 0) + step * (1 + 5 * steep * steep + 4 * (tilt[t] ?? 0) ** 2 + (steep > 0.9 ? 30 : 0)) * 10;
            if (price >= (cost[t] ?? 0)) continue;
            cost[t] = price;
            from[t] = q;
            const k = Math.max(b, Math.floor(price));
            while (buckets.length <= k) buckets.push([]);
            buckets[k]?.push(t);
          }
      }
    const way: number[] = [];
    for (let q = goal; q >= 0 && q !== start; q = from[q] ?? -1) way.push(q);
    path.push(...way.reverse());
  }
  // The nodes step in eighths of a turn: smooth that out.
  let route = path.map((q) => ({ x: grid.originX + (q % cols) * cell, z: grid.originZ + Math.floor(q / cols) * cell }));
  for (let pass = 0; pass < 6; pass++)
    route = route.map((p, i) => {
      const [a, b] = [route[i - 1] ?? p, route[i + 1] ?? p];
      return { x: (a.x + 2 * p.x + b.x) / 4, z: (a.z + 2 * p.z + b.z) / 4 };
    });
  const gates = stops.slice(1).map((q): Gate => {
    const i = path.indexOf(q);
    const p = route[i] ?? { x: 0, z: 0 };
    const [a, b] = [route[Math.max(0, i - 4)] ?? p, route[Math.min(route.length - 1, i + 4)] ?? p];
    return { x: p.x, z: p.z, yaw: Math.atan2(b.x - a.x, b.z - a.z), half: GATE_HALF };
  });
  return { gates, route };
};
