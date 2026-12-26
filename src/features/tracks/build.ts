import { treeSpot } from './strip';
import type { Barrier } from '@/shared';
import { clamp, createBarrierField, createHeightGrid, createRng, fbm2, lerp, noise2, smoothstep, wrap } from '@/shared';
import { surfaceAt, surfaceIndex } from '@/features/surfaces';
import type { CenterLine, DriftMark, GridSlot, JumpInfo, Stretch, LinePoint, PitLane, Projection, RacingLine, Track, TrackDef } from './types';
import { at, layLine } from './line';
import type { Line } from './line';
import { createSight, IN_SIGHT } from './sight';
import { layCourse, layRocks } from './rocks';
import { createClearance, EDGE_GAP, PIT_WIDTH } from './clearance';
import { furnish, outlines } from './furniture';
import { farEnd, venueOf } from './venue';

const CELL = 0.0625;
const MARGIN = 7;
/** Fence posts stand proud of the line the fence is drawn on. */
const FENCE_POST = 0.06;
const PIT_TAPER = 3;
const EDGE_HEIGHT = { pipe: 0.075, board: 0.11, hose: 0.045, curb: 0.06 } as const;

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

/** Raises the profile for jumps and rollers, and returns where they are. */
const buildFeatures = (def: TrackDef, line: Line): { lift: Float64Array; berm: Float64Array; tilt: Float64Array; jumps: JumpInfo[]; rollers: Stretch[] } => {
  const lift = new Float64Array(line.n);
  const berm = new Float64Array(line.n);
  const tilt = new Float64Array(line.n);
  const jumps: JumpInfo[] = [];
  const rollers: Stretch[] = [];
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
      rollers.push({ from: s, to: wrap(s + f.count * f.spacing, line.length) });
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
        const share = f.kind === 'bank' ? smoothstep(0, 0.3, t) * (1 - smoothstep(0.7, 1, t)) : smoothstep(0, 0.22, t) * (1 - smoothstep(0.78, 1, t));
        (f.kind === 'bank' ? tilt : berm)[wrap(i0 + i, line.n)] = outer * f.height * share;
      }
    }
  }
  return { lift, berm, tilt, jumps, rollers };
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

/** Clipping points stand this far in from the edge, m: a nose fits past them, and a tail over the edge does not count. */
const CLIP_IN = 0.3;
/** On a drag strip the middle of a car waits this far behind the line, so that no nose is over it. */
const STAGED = 0.32;

export const buildTrack = (def: TrackDef): Track => {
  const line = layLine(def);
  const { lift, berm, tilt, jumps, rollers } = buildFeatures(def, line);
  const profile = line.y.map((y, i) => y + (lift[i] ?? 0) + Math.abs(tilt[i] ?? 0) / 2);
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
        // A bend that leans does so from edge to edge, and stays up as far as the boards.
        const lean = lerp(at(tilt, i), at(tilt, i + 1), f);
        const leaned = Math.abs(lean) * clamp(0.5 + (Math.sign(lean) * offset) / (2 * half), 0, 1.06);
        // Mounds end at the edging; the ground blends out over the next 1.4 m.
        const shoulder = 1 - smoothstep(half + 0.05, half + 0.6, dist);
        const blend = smoothstep(half + extra + 0.25, half + extra + 1.7, away);
        h = lerp(base + raised * shoulder + (bank + leaned) * (1 - smoothstep(half + 0.2, half + 0.9, dist)), h, blend);
        cover[q] = dist / half;
        if (dist < half + EDGE_GAP + extra) surf = dist < half + EDGE_GAP ? (line.surface[o] ?? outside) : surfaceIndex(def.surface);
      }
      const bumps = surfaceAt(surf).bumps;
      if (bumps > 0) h += bumps * (noise2(x * 2.1, z * 2.1, def.seed + 5) + 0.7 * noise2(x * 5.3, z * 5.3, def.seed + 9));
      grid.heights[q] = h;
      grid.surfaces[q] = surf;
    }

  const startS = line.nodeS(def.start);
  layRocks(def, line, startS, grid);
  const course = layCourse(def, line, startS, grid);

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

  const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  const slot = (s: number, off: number): GridSlot => {
    center.at(s, p);
    return { x: p.x + p.tz * off, z: p.z - p.tx * off, yaw: Math.atan2(p.tx, p.tz) };
  };
  if (def.strip) {
    // The foot of the start tree.
    const { x, z } = treeSpot({ center, startS });
    const [r, top] = [0.11, grid.heightAt(x, z) + 1];
    barriers.push({ ax: x - r, az: z - r, bx: x + r, bz: z - r, top }, { ax: x + r, az: z - r, bx: x + r, bz: z + r, top }, { ax: x + r, az: z + r, bx: x - r, bz: z + r, top }, { ax: x - r, az: z + r, bx: x - r, bz: z - r, top });
  }
  const side = (i: number): number => (i % 2 === 0 ? 1 : -1);
  const gridSlots = def.strip
    ? [0, 1].map((i) => slot(startS - STAGED, (side(i) * def.width) / 4))
    : Array.from({ length: 6 }, (_, i) => slot(startS - 0.6 - i * 0.95, side(i) * 0.55));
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
  // One marshal for about every 25 m, on whichever side has room, never in the pit lane or on another section,
  // and where they hide the least of the track from the drivers.
  const hides = createSight({ def, center, ground: grid });
  const posts = Math.max(5, Math.round(line.length / 25));
  const marshals = Array.from({ length: posts }, (_, i) => {
    const s = wrap(startS + ((i + 0.5) * line.length) / posts, line.length);
    let best: { x: number; z: number; s: number; hidden: number } | null = null;
    for (const shift of [0, 1.5, -1.5, 3, -3, 4.5, -4.5, 6, -6]) {
      // That far from the middle of the section only if nothing nearer will do.
      if (Math.abs(shift) > 5 && best && best.hidden < 1.2) break;
      for (const side of [-def.pit.side, def.pit.side]) {
        const at2 = wrap(s + shift, line.length);
        const spot = slot(at2, side * (halfAt(at2) + 0.75 + (side === def.pit.side ? pitShare(at2) * PIT_WIDTH : 0)));
        center.project(spot.x, spot.z, probe);
        if (probe.distance <= halfAt(probe.s) + 0.55) continue;
        const hidden = Math.max(IN_SIGHT, hides(spot.x, spot.z, 0.25, 1.75));
        if (!best || hidden < best.hidden) best = { x: spot.x, z: spot.z, s: at2, hidden };
      }
    }
    if (best) return { x: best.x, z: best.z, s: best.s };
    const spot = slot(s, -def.pit.side * (halfAt(s) + 0.75));
    return { x: spot.x, z: spot.z, s };
  });
  const furniture = furnish({ def, center, core, reach: { x0: bx0, z0: bz0, x1: bx1, z1: bz1 }, clearance: createClearance(center, pit), hides, marshals, boxes: pit.boxes, startS, ground: grid }, createRng(def.seed * 977 + 11));
  barriers.push(...outlines(furniture, grid));
  const marks = def.drift?.map((m): DriftMark => {
    const [from, to] = m.kind === 'clip' ? [line.nodeS(m.at), line.nodeS(m.at)] : [line.nodeS(m.from), line.nodeS(m.to)];
    return { kind: m.kind, from, to, side: m.side, out: halfAt(from) - (m.kind === 'clip' ? CLIP_IN : 0) };
  });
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
    bankAt: (s) => {
      const u = wrap(s, line.length) / line.step;
      const i = Math.floor(u);
      return Math.abs(lerp(at(tilt, i), at(tilt, i + 1), u - i)) / (2 * at(line.half, i));
    },
    jumps: jumps.sort((a, b) => a.takeoff - b.takeoff),
    rollers,
    checkpoints: Array.from({ length: gates }, (_, i) => (i === 0 ? startS : wrap(startS + (i * line.length) / gates, line.length))),
    startS,
    ...(course && { course }),
    ...(marks && { marks }),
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
