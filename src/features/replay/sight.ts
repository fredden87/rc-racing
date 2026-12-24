import type { Track } from '@/features/tracks';
import type { Vec3 } from '@/shared';

const STEP = 0.2;
/** Room a marshal takes up, elbows included. */
const BODY = 0.3;

/** Whether no ground, track edging or marshal at a post stands between two points. */
export const inSight = (track: Pick<Track, 'ground' | 'barriers' | 'marshals'>, from: Readonly<Vec3>, to: Readonly<Vec3>): boolean => {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const square = dx * dx + dz * dz;
  for (const m of track.marshals) {
    const t = ((m.x - from.x) * dx + (m.z - from.z) * dz) / Math.max(1e-6, square);
    if (t > 0 && t < 1 && Math.hypot(from.x + dx * t - m.x, from.z + dz * t - m.z) < BODY) return false;
  }
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / STEP));
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const x = from.x + dx * t;
    const z = from.z + dz * t;
    if (track.ground.heightAt(x, z) > from.y + dy * t) return false;
    for (const b of track.barriers.near(x, z)) {
      const ex = b.bx - b.ax;
      const ez = b.bz - b.az;
      const cross = dx * ez - dz * ex;
      if (Math.abs(cross) < 1e-9) continue;
      const ax = b.ax - from.x;
      const az = b.az - from.z;
      const along = (ax * ez - az * ex) / cross;
      const across = (ax * dz - az * dx) / cross;
      if (along > 0 && along < 1 && across >= 0 && across <= 1 && b.top > from.y + dy * along) return false;
    }
  }
  return true;
};
