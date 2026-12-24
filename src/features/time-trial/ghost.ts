import { clamp, clamp01, wrap } from '@/shared';
import type { Track } from '@/features/tracks';
import type { Pose } from '@/features/vehicle-dynamics';
import { SAMPLE_HZ, STRIDE } from './codec';

/** A recorded lap that can be asked where it was, and when it was there. */
export interface Ghost {
  /** Lap time in seconds. */
  readonly time: number;
  /** Writes the pose `t` seconds into the lap, held at both ends. */
  pose(t: number, out: Pose): Pose;
  /** Seconds the ghost needed to get `metres` into the lap. */
  timeAt(metres: number): number;
}

export const createGhost = (poses: Float32Array, count: number, time: number, track: Track): Ghost => {
  const { center, startS } = track;
  const length = center.length;
  // Distance into the lap of every sample, never going backwards.
  const progress = new Float32Array(count);
  const spot = { s: 0, offset: 0, distance: 0 };
  let hint: number | undefined;
  let last = 0;
  for (let i = 0; i < count; i++) {
    center.project(poses[i * STRIDE] ?? 0, poses[i * STRIDE + 2] ?? 0, spot, hint);
    hint = spot.s;
    let d = wrap(spot.s - startS, length);
    if (i < count / 4 && d > length * 0.75) d = 0;
    if (i > (count * 3) / 4 && d < length * 0.25) d = length;
    last = Math.max(last, Math.min(d, last + 6));
    progress[i] = last;
  }
  /** Sample i is taken at i / 30 s, the last one on the line. */
  const stamp = (i: number): number => (i >= count - 1 ? time : i / SAMPLE_HZ);

  return {
    time,
    pose: (t, out) => {
      const i = clamp(Math.floor(t * SAMPLE_HZ), 0, count - 2);
      const span = stamp(i + 1) - stamp(i);
      const u = span > 1e-6 ? clamp01((t - stamp(i)) / span) : 1;
      const a = i * STRIDE;
      const b = a + STRIDE;
      const at = (k: number): number => poses[k] ?? 0;
      out.position.x = at(a) + (at(b) - at(a)) * u;
      out.position.y = at(a + 1) + (at(b + 1) - at(a + 1)) * u;
      out.position.z = at(a + 2) + (at(b + 2) - at(a + 2)) * u;
      // The shorter way between the two rotations.
      let same = 0;
      for (let k = 3; k < 7; k++) same += at(a + k) * at(b + k);
      const v = same < 0 ? -u : u;
      const q = out.rotation;
      q.x = at(a + 3) * (1 - u) + at(b + 3) * v;
      q.y = at(a + 4) * (1 - u) + at(b + 4) * v;
      q.z = at(a + 5) * (1 - u) + at(b + 5) * v;
      q.w = at(a + 6) * (1 - u) + at(b + 6) * v;
      const l = Math.hypot(q.x, q.y, q.z, q.w) || 1;
      q.x /= l;
      q.y /= l;
      q.z /= l;
      q.w /= l;
      return out;
    },
    timeAt: (metres) => {
      let lo = 0;
      let hi = count - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if ((progress[mid] ?? 0) < metres) lo = mid;
        else hi = mid;
      }
      const from = progress[lo] ?? 0;
      const span = (progress[hi] ?? 0) - from;
      const u = span > 1e-6 ? clamp01((metres - from) / span) : 1;
      return stamp(lo) + (stamp(hi) - stamp(lo)) * u;
    },
  };
};
