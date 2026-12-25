import type { Barrier } from '@/shared';
import { clamp, createBarrierField, createHeightGrid, createRng, fbm2, lerp, noise2, smoothstep, wrap } from '@/shared';
import { surfaceAt, surfaceIndex } from '@/features/surfaces';
import type { CenterLine, GridSlot, JumpInfo, LinePoint, PitLane, Projection, RacingLine, Track, TrackDef, TrackFeature } from './types';
import { createClearance, EDGE_GAP, PIT_WIDTH } from './clearance';
import { furnish, outlines } from './furniture';
import { farEnd, venueOf } from './venue';

const STEP = 0.1;
const CELL = 0.0625;
const MARGIN = 7;
/** Fence posts stand proud of the line the fence is drawn on. */
const FENCE_POST = 0.06;
const PIT_TAPER = 3;
const EDGE_HEIGHT = { pipe: 0.075, board: 0.11, hose: 0.045, curb: 0.06 } as const;

const at = (a: ArrayLike<number>, i: number): number => a[((i % a.length) + a.length) % a.length] ?? 0;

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

/**
 * The level of the land the track is laid on. Every part of the line pulls the ground around it to its
 * own height, so sections at different heights get a slope between them, and far out it falls to zero.
 */
const landscape = (line: Line, x0: number, z0: number, width: number, depth: number): ((x: number, z: number) => number) => {
  if (line.y.every((v) => Math.abs(v) < 1e-6)) return () => 0;
  const cell = 0.4;
  const cols = Math.ceil(width / cell) + 2;
  const rows = Math.ceil(depth / cell) + 2;
  const field = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = x0 + c * cell;
      const z = z0 + r * cell;
      let weight = 0;
      let sum = 0;
      let near = Infinity;
      for (let i = 0; i < line.n; i += 5) {
        const d = (x - (line.x[i] ?? 0)) ** 2 + (z - (line.z[i] ?? 0)) ** 2 + 0.04;
        const w = 1 / (d * d * d);
        weight += w;
        sum += w * (line.y[i] ?? 0);
        if (d < near) near = d;
      }
      field[r * cols + c] = (sum / weight) * (1 - smoothstep(3.5, 6.8, Math.sqrt(near)));
    }
  return (x, z) => {
    const gx = clamp((x - x0) / cell, 0, cols - 1.001);
    const gz = clamp((z - z0) / cell, 0, rows - 1.001);
    const c = Math.floor(gx);
    const r = Math.floor(gz);
    const q = r * cols + c;
    return lerp(lerp(field[q] ?? 0, field[q + 1] ?? 0, gx - c), lerp(field[q + cols] ?? 0, field[q + cols + 1] ?? 0, gx - c), gz - r);
  };
};

interface Line {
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
}

const layLine = (def: TrackDef): Line => {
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
  };
};

/** Where each jump and set of rollers begins along the lap and how far it runs, in metres. */
export const featureSpans = (def: TrackDef): { readonly kind: TrackFeature['kind']; readonly from: number; readonly length: number }[] => {
  const line = layLine(def);
  return def.features.flatMap((f) => {
    if (f.kind === 'berm') return [];
    const length =
      f.kind === 'tabletop' ? f.up + f.flat + f.down : f.kind === 'double' ? f.up + f.gap + f.down : f.kind === 'kicker' ? f.up + 0.25 : f.count * f.spacing;
    return [{ kind: f.kind, from: line.nodeS(f.at), length }];
  });
};

/** Raises the profile for jumps and rollers, and returns the jumps for the AI. */
const buildFeatures = (def: TrackDef, line: Line): { lift: Float64Array; berm: Float64Array; jumps: JumpInfo[] } => {
  const lift = new Float64Array(line.n);
  const berm = new Float64Array(line.n);
  const jumps: JumpInfo[] = [];
  const paint = (from: number, len: number, f: (d: number) => number, surface?: number): void => {
    const i0 = Math.floor(from / line.step);
    const m = Math.ceil(len / line.step);
    for (let i = 0; i <= m; i++) {
      const k = wrap(i0 + i, line.n);
      const d = clamp(i * line.step, 0, len);
      lift[k] = Math.max(lift[k] ?? 0, f(d));
      if (surface !== undefined) line.surface[k] = surface;
    }
  };
  // A face that steepens to the lip gives a clean launch.
  const face = (d: number, up: number, h: number): number => h * (0.35 * (d / up) + 0.65 * (d / up) ** 2);
  const slope = (d: number, down: number, h: number): number => h * (1 - smoothstep(0, down, d));
  for (const f of def.features) {
    const s = line.nodeS(f.at);
    const surf = 'surface' in f && f.surface ? surfaceIndex(f.surface) : undefined;
    if (f.kind === 'tabletop') {
      paint(s, f.up + f.flat + f.down, (d) =>
        d < f.up ? face(d, f.up, f.height) : d < f.up + f.flat ? f.height : slope(d - f.up - f.flat, f.down, f.height), surf);
      jumps.push({ takeoff: wrap(s + f.up, line.length), landing: wrap(s + f.up + f.flat, line.length), height: f.height });
    } else if (f.kind === 'double') {
      const back = Math.min(f.gap * 0.4, 0.9);
      paint(s, f.up + f.gap + f.down, (d) => {
        if (d < f.up) return face(d, f.up, f.height);
        const g = d - f.up;
        if (g < back) return slope(g, back, f.height);
        if (g > f.gap - back && g < f.gap) return f.height * smoothstep(0, back, g - f.gap + back);
        return g >= f.gap ? slope(g - f.gap, f.down, f.height) : 0;
      }, surf);
      jumps.push({ takeoff: wrap(s + f.up, line.length), landing: wrap(s + f.up + f.gap, line.length), height: f.height });
    } else if (f.kind === 'kicker') {
      paint(s, f.up + 0.25, (d) => (d < f.up ? face(d, f.up, f.height) : slope(d - f.up, 0.25, f.height)), surf);
      jumps.push({ takeoff: wrap(s + f.up, line.length), landing: wrap(s + f.up + 2.2, line.length), height: f.height });
    } else if (f.kind === 'rollers') {
      paint(s, f.count * f.spacing, (d) => f.height * 0.5 * (1 - Math.cos((d / f.spacing) * Math.PI * 2)));
    } else {
      const to = line.nodeS(f.to);
      const len = wrap(to - s, line.length);
      const i0 = Math.floor(s / line.step);
      const m = Math.floor(len / line.step);
      let turn = 0;
      for (let i = 0; i <= m; i++) turn += at(line.k, i0 + i);
      const outer = turn > 0 ? -1 : 1;
      for (let i = 0; i <= m; i++) {
        const t = i / m;
        berm[wrap(i0 + i, line.n)] = outer * f.height * smoothstep(0, 0.22, t) * (1 - smoothstep(0.78, 1, t));
      }
    }
  }
  return { lift, berm, jumps };
};

const makeCenter = (line: Line, heights: Float64Array): CenterLine => {
  const { n, step, length } = line;
  // Coarse buckets for searches without a hint.
  return {
    length,
    at: (s, out: LinePoint) => {
      const u = wrap(s, length) / step;
      const i = Math.floor(u);
      const t = u - i;
      out.x = lerp(at(line.x, i), at(line.x, i + 1), t);
      out.z = lerp(at(line.z, i), at(line.z, i + 1), t);
      out.y = lerp(at(heights, i), at(heights, i + 1), t);
      out.tx = lerp(at(line.tx, i), at(line.tx, i + 1), t);
      out.tz = lerp(at(line.tz, i), at(line.tz, i + 1), t);
      out.half = lerp(at(line.half, i), at(line.half, i + 1), t);
      out.curvature = lerp(at(line.k, i), at(line.k, i + 1), t);
      out.surface = at(line.surface, i);
      return out;
    },
    project: (x, z, out: Projection, hint) => {
      let best = Infinity;
      let bi = 0;
      const test = (i: number): void => {
        const k = wrap(i, n);
        const dx = x - (line.x[k] ?? 0);
        const dz = z - (line.z[k] ?? 0);
        const d = dx * dx + dz * dz;
        if (d < best) {
          best = d;
          bi = k;
        }
      };
      if (hint === undefined) {
        for (let i = 0; i < n; i += 4) test(i);
        const c = bi;
        for (let i = -4; i <= 4; i++) test(c + i);
      } else {
        const c = Math.round(wrap(hint, length) / step);
        for (let i = -40; i <= 40; i += 4) test(c + i);
        const m = bi;
        for (let i = -4; i <= 4; i++) test(m + i);
      }
      const dx = x - (line.x[bi] ?? 0);
      const dz = z - (line.z[bi] ?? 0);
      const tx = line.tx[bi] ?? 0;
      const tz = line.tz[bi] ?? 1;
      out.s = wrap(bi * step + dx * tx + dz * tz, length);
      out.offset = dx * tz - dz * tx;
      out.distance = Math.sqrt(best);
      return out;
    },
  };
};

/** Relaxes the path towards least bending inside the track, coarse to fine, then measures its curvature. */
const makeRacingLine = (line: Line): RacingLine => {
  let off: Float64Array = new Float64Array(1);
  let px = off;
  let pz = off;
  let m = 1;
  let ds = line.length;
  for (const spacing of [2.4, 1.2, 0.4]) {
    const before = off;
    m = Math.round(line.length / spacing);
    ds = line.length / m;
    const idx = Array.from({ length: m }, (_, i) => Math.round((i * ds) / line.step) % line.n);
    off = Float64Array.from(idx, (_, i) => {
      const u = (i / m) * before.length;
      return lerp(at(before, Math.floor(u)), at(before, Math.floor(u) + 1), u % 1);
    });
    px = new Float64Array(m);
    pz = new Float64Array(m);
    const put = (i: number): void => {
      const k = idx[i] ?? 0;
      // Left of travel is (tz, -tx).
      px[i] = (line.x[k] ?? 0) + (line.tz[k] ?? 0) * (off[i] ?? 0);
      pz[i] = (line.z[k] ?? 0) - (line.tx[k] ?? 0) * (off[i] ?? 0);
    };
    for (let i = 0; i < m; i++) put(i);
    for (let pass = 0; pass < 500; pass++)
      for (let i = 0; i < m; i++) {
        const k = idx[i] ?? 0;
        const nx = line.tz[k] ?? 0;
        const nz = -(line.tx[k] ?? 0);
        // Gradient of the squared second difference, plus a little shortening.
        const gx = at(px, i - 2) - 4 * at(px, i - 1) + 6 * at(px, i) - 4 * at(px, i + 1) + at(px, i + 2);
        const gz = at(pz, i - 2) - 4 * at(pz, i - 1) + 6 * at(pz, i) - 4 * at(pz, i + 1) + at(pz, i + 2);
        const lx = 2 * at(px, i) - at(px, i - 1) - at(px, i + 1);
        const lz = 2 * at(pz, i) - at(pz, i - 1) - at(pz, i + 1);
        const pull = 0.02 * spacing * spacing;
        const room = Math.max(0.1, (line.half[k] ?? 1) - 0.34);
        off[i] = clamp((off[i] ?? 0) - 0.15 * ((gx + pull * lx) * nx + (gz + pull * lz) * nz), -room, room);
        put(i);
      }
  }
  const k = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    const ax = at(px, i) - at(px, i - 1);
    const az = at(pz, i) - at(pz, i - 1);
    const bx = at(px, i + 1) - at(px, i);
    const bz = at(pz, i + 1) - at(pz, i);
    k[i] = Math.atan2(az * bx - ax * bz, ax * bx + az * bz) / ((Math.hypot(ax, az) + Math.hypot(bx, bz)) / 2);
  }
  const read = (a: Float64Array, s: number): number => {
    const u = wrap(s, line.length) / ds;
    const i = Math.floor(u);
    return lerp(at(a, i), at(a, i + 1), u - i);
  };
  const smooth = k.map((_, i) => (at(k, i - 1) + 2 * at(k, i) + at(k, i + 1)) / 4);
  return { offsetAt: (s) => read(off, s), curvatureAt: (s) => read(smooth, s) };
};

export const buildTrack = (def: TrackDef): Track => {
  const line = layLine(def);
  const { lift, berm, jumps } = buildFeatures(def, line);
  const profile = line.y.map((y, i) => y + (lift[i] ?? 0));
  const center = makeCenter(line, profile);

  // Pit lane as an extra strip on one side of the track.
  const pitEntry = line.nodeS(def.pit.at);
  const pitExit = line.nodeS(def.pit.to);
  const pitLength = wrap(pitExit - pitEntry, line.length);
  /** 0 outside the pit stretch, 1 in it, ramping at both ends. */
  const pitShare = (s: number): number => {
    const d = wrap(s - pitEntry, line.length);
    return d > pitLength ? 0 : smoothstep(0, PIT_TAPER, d) * (1 - smoothstep(pitLength - PIT_TAPER, pitLength, d));
  };

  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (let i = 0; i < line.n; i++) {
    x0 = Math.min(x0, line.x[i] ?? 0);
    x1 = Math.max(x1, line.x[i] ?? 0);
    z0 = Math.min(z0, line.z[i] ?? 0);
    z1 = Math.max(z1, line.z[i] ?? 0);
  }
  const core = { x0, z0, x1, z1 };
  const venue = venueOf(def, core);
  x0 -= MARGIN;
  z0 -= MARGIN;
  const cols = Math.ceil((x1 + MARGIN - x0) / CELL) + 1;
  const rows = Math.ceil((z1 + MARGIN - z0) / CELL) + 1;
  const grid = createHeightGrid(x0, z0, CELL, cols, rows);

  // Nearest centre-line sample for every cell close to the track, relative to its half width.
  const reach = 4.6;
  const owner = new Int32Array(cols * rows).fill(-1);
  const nearest = new Float32Array(cols * rows).fill(reach * reach);
  const span = Math.ceil(reach / CELL);
  for (let i = 0; i < line.n; i += 2) {
    const cx = ((line.x[i] ?? 0) - x0) / CELL;
    const cz = ((line.z[i] ?? 0) - z0) / CELL;
    const c0 = Math.max(0, Math.floor(cx) - span);
    const c1 = Math.min(cols - 1, Math.floor(cx) + span);
    const r0 = Math.max(0, Math.floor(cz) - span);
    const r1 = Math.min(rows - 1, Math.floor(cz) + span);
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        const d = ((c - cx) ** 2 + (r - cz) ** 2) * CELL * CELL;
        const q = r * cols + c;
        if (d < (nearest[q] ?? 0)) {
          nearest[q] = d;
          owner[q] = i;
        }
      }
  }
  const outside = surfaceIndex(def.outside);
  const terrain = (x: number, z: number): number => fbm2(x / def.terrain.scale, z / def.terrain.scale, def.seed, 3) * def.terrain.height;
  const land = landscape(line, x0, z0, (cols - 1) * CELL, (rows - 1) * CELL);
  const cover = new Float32Array(cols * rows).fill(9);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const q = r * cols + c;
      const x = x0 + c * CELL;
      const z = z0 + r * CELL;
      const o = owner[q] ?? -1;
      const level = land(x, z);
      let h = level + terrain(x, z);
      let surf = outside;
      if (o >= 0) {
        const tx = line.tx[o] ?? 0;
        const tz = line.tz[o] ?? 1;
        const dx = x - (line.x[o] ?? 0);
        const dz = z - (line.z[o] ?? 0);
        const along = clamp((dx * tx + dz * tz) / line.step, -2, 2);
        const offset = dx * tz - dz * tx;
        const half = line.half[o] ?? 1;
        const i = Math.floor(o + along);
        const f = o + along - i;
        const s = wrap((o + along) * line.step, line.length);
        const extra = Math.sign(offset) === def.pit.side ? pitShare(s) * PIT_WIDTH : 0;
        const dist = Math.abs(offset);
        const away = Math.sqrt(nearest[q] ?? 0);
        // Towards the edges the track's own level gives way to the lie of the land, which has no seam
        // where the nearest part of the line jumps from one side of a climbing hairpin to the other.
        const base = lerp(lerp(at(line.y, i), at(line.y, i + 1), f), level, smoothstep(half * 0.2, half * 0.9, away));
        const raised = lerp(at(lift, i), at(lift, i + 1), f);
        const b = lerp(at(berm, i), at(berm, i + 1), f);
        const bank = b !== 0 && Math.sign(b) === Math.sign(offset) ? Math.abs(b) * smoothstep(half * 0.15, half * 1.05, dist) ** 1.4 : 0;
        // Mounds end at the edging; the ground blends out over the next 1.4 m.
        const shoulder = 1 - smoothstep(half + 0.05, half + 0.6, dist);
        const blend = smoothstep(half + extra + 0.25, half + extra + 1.7, away);
        h = lerp(base + raised * shoulder + bank * (1 - smoothstep(half + 0.2, half + 0.9, dist)), h, blend);
        cover[q] = dist / half;
        if (dist < half + EDGE_GAP + extra) surf = dist < half + EDGE_GAP ? (line.surface[o] ?? outside) : surfaceIndex(def.surface);
      }
      const bumps = surfaceAt(surf).bumps;
      if (bumps > 0) h += bumps * (noise2(x * 2.1, z * 2.1, def.seed + 5) + 0.7 * noise2(x * 5.3, z * 5.3, def.seed + 9));
      grid.heights[q] = h;
      grid.surfaces[q] = surf;
    }

  // Edging on both sides, left out where another part of the track passes.
  const barriers: Barrier[] = [];
  const probe: Projection = { s: 0, offset: 0, distance: 0 };
  const covered = (x: number, z: number, s: number): boolean => {
    for (let i = 0; i < line.n; i += 3) {
      const gap = Math.abs(wrap(i * line.step - s + line.length / 2, line.length) - line.length / 2);
      if (gap < 4) continue;
      const d = Math.hypot(x - (line.x[i] ?? 0), z - (line.z[i] ?? 0));
      if (d < (line.half[i] ?? 1) + EDGE_GAP * 0.5) return true;
    }
    // Tight inside corners fold the offset line back over the track itself.
    center.project(x, z, probe, s);
    return Math.abs(probe.offset) < at(line.half, Math.round(probe.s / line.step)) - 0.02;
  };
  const wall = (offsetAt: (s: number) => number | null): void => {
    let prev: { x: number; z: number } | null = null;
    const pieces = Math.round(line.length / 0.3);
    for (let i = 0; i <= pieces; i++) {
      const s = (i / pieces) * line.length;
      const off = offsetAt(wrap(s, line.length));
      const k = Math.round(s / line.step) % line.n;
      const x = off === null ? 0 : (line.x[k] ?? 0) + (line.tz[k] ?? 0) * off;
      const z = off === null ? 0 : (line.z[k] ?? 0) - (line.tx[k] ?? 0) * off;
      if (off === null || covered(x, z, s)) {
        prev = null;
        continue;
      }
      if (prev) {
        const top = Math.max(grid.heightAt(x, z), grid.heightAt(prev.x, prev.z)) + EDGE_HEIGHT[def.edge];
        barriers.push({ ax: prev.x, az: prev.z, bx: x, bz: z, top });
      }
      prev = { x, z };
    }
  };
  const halfAt = (s: number): number => at(line.half, Math.round(s / line.step));
  for (const side of [1, -1] as const)
    wall((s) => side * (halfAt(s) + EDGE_GAP + (side === def.pit.side ? pitShare(s) * PIT_WIDTH : 0)));
  // The divider between track and pit lane, open at both ends.
  wall((s) => {
    const d = wrap(s - pitEntry, line.length);
    return d > PIT_TAPER + 0.6 && d < pitLength - PIT_TAPER - 0.6 ? def.pit.side * (halfAt(s) + EDGE_GAP) : null;
  });
  // The fence round the ground, or the end of the modelled land where the club's ground reaches further.
  const edging = barriers.slice();
  const bx0 = Math.max(x0 + 0.5, venue.x0 + FENCE_POST);
  const bz0 = Math.max(z0 + 0.5, venue.z0 + FENCE_POST);
  const bx1 = Math.min(x0 + (cols - 1) * CELL - 0.5, venue.x1 - FENCE_POST);
  const bz1 = Math.min(z0 + (rows - 1) * CELL - 0.5, venue.z1 - Math.max(FENCE_POST, farEnd(def.venue)));
  const fence = (ax: number, az: number, bx: number, bz: number): void => {
    barriers.push({ ax, az, bx, bz, top: 50 });
  };
  fence(bx0, bz0, bx1, bz0);
  fence(bx1, bz0, bx1, bz1);
  fence(bx1, bz1, bx0, bz1);
  fence(bx0, bz1, bx0, bz0);

  const startS = line.nodeS(def.start);
  const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  const slot = (s: number, off: number): GridSlot => {
    center.at(s, p);
    return { x: p.x + p.tz * off, z: p.z - p.tx * off, yaw: Math.atan2(p.tx, p.tz) };
  };
  const gridSlots = Array.from({ length: 6 }, (_, i) => slot(startS - 0.6 - i * 0.95, (i % 2 === 0 ? 1 : -1) * 0.55));
  const laneOffset = (s: number): number => def.pit.side * (halfAt(wrap(s, line.length)) + EDGE_GAP + PIT_WIDTH * 0.52) * pitShare(s);
  const boxLength = pitLength - 2 * PIT_TAPER - 2;
  const pit: PitLane = {
    side: def.pit.side,
    entry: pitEntry,
    exit: pitExit,
    laneOffset,
    boxes: Array.from({ length: 6 }, (_, i) => {
      const s = wrap(pitEntry + PIT_TAPER + 1 + (boxLength * (i + 0.5)) / 6, line.length);
      return { ...slot(s, laneOffset(s)), s };
    }),
  };
  // One marshal for about every 25 m, on whichever side has room, never in the pit lane or on another section.
  const posts = Math.max(5, Math.round(line.length / 25));
  const marshals = Array.from({ length: posts }, (_, i) => {
    const s = wrap(startS + ((i + 0.5) * line.length) / posts, line.length);
    for (const shift of [0, 1.5, -1.5, 3, -3, 4.5, -4.5])
      for (const side of [-def.pit.side, def.pit.side]) {
        const at2 = wrap(s + shift, line.length);
        const spot = slot(at2, side * (halfAt(at2) + 0.75 + (side === def.pit.side ? pitShare(at2) * PIT_WIDTH : 0)));
        center.project(spot.x, spot.z, probe);
        if (probe.distance > halfAt(probe.s) + 0.55) return { x: spot.x, z: spot.z, s: at2 };
      }
    const spot = slot(s, -def.pit.side * (halfAt(s) + 0.75));
    return { x: spot.x, z: spot.z, s };
  });
  const furniture = furnish({ def, center, core, reach: { x0: bx0, z0: bz0, x1: bx1, z1: bz1 }, clearance: createClearance(center, pit), marshals, boxes: pit.boxes, startS, ground: grid }, createRng(def.seed * 977 + 11));
  barriers.push(...outlines(furniture, grid));
  const gates = Math.max(8, Math.round(line.length / 9));
  return {
    def,
    ground: grid,
    barriers: createBarrierField(barriers),
    edging,
    venue,
    furniture,
    center,
    racing: makeRacingLine(line),
    jumps: jumps.sort((a, b) => a.takeoff - b.takeoff),
    checkpoints: Array.from({ length: gates }, (_, i) => (i === 0 ? startS : wrap(startS + (i * line.length) / gates, line.length))),
    startS,
    grid: gridSlots,
    pit,
    marshals,
    coverageAt: (x, z) => {
      const c = clamp(Math.round((x - x0) / CELL), 0, cols - 1);
      const r = clamp(Math.round((z - z0) / CELL), 0, rows - 1);
      return cover[r * cols + c] ?? 9;
    },
  };
};
