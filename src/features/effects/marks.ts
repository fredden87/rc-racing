/** Tyre marks: a ring buffer of ribbon quads laid on the ground, one trail per wheel. */

/** A trail gets a new quad after this far, and breaks if it jumps further than the second. */
const SPACING = 0.085;
const BREAK = 0.45;
/** Above the ground, so the mark is not swallowed by the bumps of the mesh. */
const LIFT = 0.004;

export interface Marks {
  /** Quads held. */
  readonly capacity: number;
  /** Quads ever written; the newest is number written - 1. */
  readonly written: number;
  /** 4 vertices per quad: old left, old right, new left, new right. */
  readonly position: Float32Array;
  /** Per vertex: rgb the ground is multiplied by, and strength. */
  readonly color: Float32Array;
  /** Per vertex: -1 or 1 across the ribbon, and the quad's sequence number. */
  readonly meta: Float32Array;
  /** Carries a wheel's trail to (x, z). */
  add(trail: number, x: number, z: number, halfWidth: number, tint: readonly [number, number, number], strength: number): void;
  /** The wheel left the ground, or stopped marking. */
  lift(trail: number): void;
  liftAll(): void;
}

export const createMarks = (capacity: number, trails: number, heightAt: (x: number, z: number) => number): Marks => {
  const position = new Float32Array(capacity * 12);
  const color = new Float32Array(capacity * 16);
  const meta = new Float32Array(capacity * 8);
  const down = new Uint8Array(trails);
  /** Per trail: centre x z, then the left and right edge points and the strength there. */
  const WIDE = 9;
  const last = new Float32Array(trails * WIDE);
  const tints = new Float32Array(trails * 3);
  let written = 0;

  return {
    capacity,
    get written() {
      return written;
    },
    position,
    color,
    meta,
    add: (trail, x, z, halfWidth, tint, strength) => {
      const t = trail * WIDE;
      if (!down[trail]) {
        down[trail] = 1;
        last[t] = x;
        last[t + 1] = z;
        // No direction yet: the first quad makes up both of its ends.
        last[t + 8] = -1;
        return;
      }
      const dx = x - (last[t] ?? 0);
      const dz = z - (last[t + 1] ?? 0);
      const length = Math.hypot(dx, dz);
      if (length < SPACING) return;
      if (length > BREAK) {
        last[t] = x;
        last[t + 1] = z;
        last[t + 8] = -1;
        return;
      }
      // Left of travel is (dz, -dx).
      const sx = (dz / length) * halfWidth;
      const sz = (-dx / length) * halfWidth;
      const lx = x + sx;
      const lz = z + sz;
      const rx = x - sx;
      const rz = z - sz;
      const ly = heightAt(lx, lz) + LIFT;
      const ry = heightAt(rx, rz) + LIFT;
      if ((last[t + 8] ?? -1) < 0) {
        const ox = last[t] ?? 0;
        const oz = last[t + 1] ?? 0;
        last[t + 2] = ox + sx;
        last[t + 3] = heightAt(ox + sx, oz + sz) + LIFT;
        last[t + 4] = oz + sz;
        last[t + 5] = ox - sx;
        last[t + 6] = heightAt(ox - sx, oz - sz) + LIFT;
        last[t + 7] = oz - sz;
        // Fade in from nothing.
        last[t + 8] = 0;
        tints.set(tint, trail * 3);
      }
      const q = written % capacity;
      const p = q * 12;
      for (let k = 0; k < 6; k++) position[p + k] = last[t + 2 + k] ?? 0;
      position[p + 6] = lx;
      position[p + 7] = ly;
      position[p + 8] = lz;
      position[p + 9] = rx;
      position[p + 10] = ry;
      position[p + 11] = rz;
      for (let v = 0; v < 4; v++) {
        const c = q * 16 + v * 4;
        const old = v < 2;
        color[c] = old ? (tints[trail * 3] ?? 1) : tint[0];
        color[c + 1] = old ? (tints[trail * 3 + 1] ?? 1) : tint[1];
        color[c + 2] = old ? (tints[trail * 3 + 2] ?? 1) : tint[2];
        color[c + 3] = old ? (last[t + 8] ?? 0) : strength;
        meta[q * 8 + v * 2] = v % 2 === 0 ? 1 : -1;
        meta[q * 8 + v * 2 + 1] = written;
      }
      written++;
      last[t] = x;
      last[t + 1] = z;
      last[t + 2] = lx;
      last[t + 3] = ly;
      last[t + 4] = lz;
      last[t + 5] = rx;
      last[t + 6] = ry;
      last[t + 7] = rz;
      last[t + 8] = strength;
      tints.set(tint, trail * 3);
    },
    lift: (trail) => {
      down[trail] = 0;
    },
    liftAll: () => down.fill(0),
  };
};
