import { clamp } from '@/shared';
import type { Pose } from '@/features/vehicle-dynamics';

/** Poses are sampled this often during a lap. */
export const SAMPLE_HZ = 30;
/** Longer laps than this are not kept. */
export const MAX_LAP_SECONDS = 180;
export const MAX_SAMPLES = SAMPLE_HZ * MAX_LAP_SECONDS + 2;
/** Floats per sample in memory: position and rotation quaternion. */
export const STRIDE = 7;

const VERSION = 1;
/** Bytes per stored sample: three 16 bit coordinates and a 32 bit rotation. */
const BYTES = 10;
/** Stored units: 2 mm across the ground, 1 mm up. */
const FLAT = 0.002;
const UP = 0.001;
export const MAX_GHOST_CHARS = Math.ceil((1 + MAX_SAMPLES * BYTES) / 3) * 4;

const int16 = (v: number): number => clamp(Math.round(v), -32767, 32767);

/** Smallest three: drop the largest component, which follows from the other three. */
const packRotation = (q: readonly number[]): number => {
  let largest = 0;
  for (let i = 1; i < 4; i++) if (Math.abs(q[i] ?? 0) > Math.abs(q[largest] ?? 0)) largest = i;
  const sign = (q[largest] ?? 1) < 0 ? -1 : 1;
  let out = largest;
  for (let i = 0; i < 4; i++) {
    if (i === largest) continue;
    const unit = clamp(((q[i] ?? 0) * sign * Math.SQRT2 + 1) / 2, 0, 1);
    out = out * 1024 + Math.round(unit * 1023);
  }
  return out;
};

const unpackRotation = (packed: number, out: Float32Array, at: number): void => {
  const largest = Math.floor(packed / 1024 ** 3);
  let rest = packed;
  let sum = 0;
  for (let i = 3; i >= 0; i--) {
    if (i === largest) continue;
    const v = ((rest % 1024) / 1023) * Math.SQRT2 - Math.SQRT1_2;
    rest = Math.floor(rest / 1024);
    out[at + i] = v;
    sum += v * v;
  }
  out[at + largest] = Math.sqrt(Math.max(0, 1 - sum));
};

/** Writes one pose into a sample buffer. */
export const writeSample = (poses: Float32Array, index: number, pose: Pose): void => {
  const at = index * STRIDE;
  const { position: p, rotation: r } = pose;
  poses[at] = p.x;
  poses[at + 1] = p.y;
  poses[at + 2] = p.z;
  poses[at + 3] = r.x;
  poses[at + 4] = r.y;
  poses[at + 5] = r.z;
  poses[at + 6] = r.w;
};

/** Quantises the samples of one lap into a compact base64 string. */
export const encodeGhost = (poses: Float32Array, count: number): string => {
  const bytes = new Uint8Array(1 + count * BYTES);
  const view = new DataView(bytes.buffer);
  view.setUint8(0, VERSION);
  for (let i = 0; i < count; i++) {
    const at = i * STRIDE;
    const o = 1 + i * BYTES;
    view.setInt16(o, int16((poses[at] ?? 0) / FLAT), true);
    view.setInt16(o + 2, int16((poses[at + 1] ?? 0) / UP), true);
    view.setInt16(o + 4, int16((poses[at + 2] ?? 0) / FLAT), true);
    view.setUint32(o + 6, packRotation([poses[at + 3] ?? 0, poses[at + 4] ?? 0, poses[at + 5] ?? 0, poses[at + 6] ?? 1]), true);
  }
  let text = '';
  for (let i = 0; i < bytes.length; i += 4096) text += String.fromCharCode(...bytes.subarray(i, i + 4096));
  return btoa(text);
};

/** The reverse of encodeGhost. Throws on anything it did not write. */
export const decodeGhost = (text: string): { poses: Float32Array; count: number } => {
  if (text.length > MAX_GHOST_CHARS) throw new Error('ghost is too large');
  const raw = atob(text);
  const count = (raw.length - 1) / BYTES;
  if (!Number.isInteger(count) || count < 2 || count > MAX_SAMPLES || raw.charCodeAt(0) !== VERSION) throw new Error('not a ghost');
  const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const poses = new Float32Array(count * STRIDE);
  for (let i = 0; i < count; i++) {
    const at = i * STRIDE;
    const o = 1 + i * BYTES;
    poses[at] = view.getInt16(o, true) * FLAT;
    poses[at + 1] = view.getInt16(o + 2, true) * UP;
    poses[at + 2] = view.getInt16(o + 4, true) * FLAT;
    unpackRotation(view.getUint32(o + 6, true), poses, at + 3);
  }
  return { poses, count };
};
