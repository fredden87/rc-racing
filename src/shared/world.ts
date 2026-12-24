import type { Vec3 } from './math';
import { clamp } from './math';

export interface GroundHit {
  height: number;
  normal: Vec3;
  /** Index into the surface catalog. */
  surface: number;
}

/** The drivable world as the physics sees it. */
export interface Ground {
  heightAt(x: number, z: number): number;
  sample(x: number, z: number, out: GroundHit): GroundHit;
}

/** A wall segment in plan view that stands `height` above the ground. */
export interface Barrier {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  /** World height of its top edge. */
  top: number;
}

/** Barriers in a uniform grid, so a car only looks at the ones around it. */
export interface BarrierField {
  readonly all: readonly Barrier[];
  near(x: number, z: number): readonly Barrier[];
}

export interface HeightGrid extends Ground {
  readonly originX: number;
  readonly originZ: number;
  readonly cell: number;
  readonly cols: number;
  readonly rows: number;
  readonly heights: Float32Array;
  readonly surfaces: Uint8Array;
}

export const createHeightGrid = (
  originX: number,
  originZ: number,
  cell: number,
  cols: number,
  rows: number,
): HeightGrid => {
  const heights = new Float32Array(cols * rows);
  const surfaces = new Uint8Array(cols * rows);
  const h = (c: number, r: number): number => heights[r * cols + c] ?? 0;
  const heightAt = (x: number, z: number): number => {
    const gx = clamp((x - originX) / cell, 0, cols - 1.001);
    const gz = clamp((z - originZ) / cell, 0, rows - 1.001);
    const c = Math.floor(gx);
    const r = Math.floor(gz);
    const u = gx - c;
    const v = gz - r;
    return (h(c, r) * (1 - u) + h(c + 1, r) * u) * (1 - v) + (h(c, r + 1) * (1 - u) + h(c + 1, r + 1) * u) * v;
  };
  return {
    originX,
    originZ,
    cell,
    cols,
    rows,
    heights,
    surfaces,
    heightAt,
    sample: (x, z, out) => {
      const e = cell;
      const nx = heightAt(x - e, z) - heightAt(x + e, z);
      const nz = heightAt(x, z - e) - heightAt(x, z + e);
      const l = Math.hypot(nx, 2 * e, nz);
      out.normal.x = nx / l;
      out.normal.y = (2 * e) / l;
      out.normal.z = nz / l;
      out.height = heightAt(x, z);
      const c = clamp(Math.round((x - originX) / cell), 0, cols - 1);
      const r = clamp(Math.round((z - originZ) / cell), 0, rows - 1);
      out.surface = surfaces[r * cols + c] ?? 0;
      return out;
    },
  };
};

const NONE: readonly Barrier[] = [];

export const createBarrierField = (all: readonly Barrier[], cell = 1, reach = 0.4): BarrierField => {
  const map = new Map<number, Barrier[]>();
  const key = (cx: number, cz: number): number => (cx + 4096) * 8192 + (cz + 4096);
  for (const b of all) {
    const x0 = Math.floor((Math.min(b.ax, b.bx) - reach) / cell);
    const x1 = Math.floor((Math.max(b.ax, b.bx) + reach) / cell);
    const z0 = Math.floor((Math.min(b.az, b.bz) - reach) / cell);
    const z1 = Math.floor((Math.max(b.az, b.bz) + reach) / cell);
    for (let x = x0; x <= x1; x++)
      for (let z = z0; z <= z1; z++) {
        const list = map.get(key(x, z));
        if (list) list.push(b);
        else map.set(key(x, z), [b]);
      }
  }
  return { all, near: (x, z) => map.get(key(Math.floor(x / cell), Math.floor(z / cell))) ?? NONE };
};
