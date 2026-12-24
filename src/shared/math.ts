export interface Vec3 {
  x: number;
  y: number;
  z: number;
}
export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export const vec3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
export const quat = (): Quat => ({ x: 0, y: 0, z: 0, w: 1 });

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const clamp01 = (v: number): number => clamp(v, 0, 1);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smoothstep = (a: number, b: number, v: number): number => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Fraction to move towards a target in dt so that the result does not depend on the frame rate. */
export const damp = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
/** Wraps an angle to [-PI, PI]. */
export const wrapAngle = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
/** Wraps v to [0, size). */
export const wrap = (v: number, size: number): number => ((v % size) + size) % size;

export const set3 = (o: Vec3, x: number, y: number, z: number): Vec3 => {
  o.x = x;
  o.y = y;
  o.z = z;
  return o;
};
export const copy3 = (o: Vec3, a: Vec3): Vec3 => set3(o, a.x, a.y, a.z);
export const addScaled = (o: Vec3, a: Vec3, s: number): Vec3 => set3(o, o.x + a.x * s, o.y + a.y * s, o.z + a.z * s);
export const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const length3 = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);
/** o may alias a or b. */
export const cross = (o: Vec3, a: Vec3, b: Vec3): Vec3 =>
  set3(o, a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const normalize = (o: Vec3): Vec3 => {
  const l = length3(o) || 1;
  return set3(o, o.x / l, o.y / l, o.z / l);
};

/** Rotates v by q into o. o may alias v. */
export const rotate = (o: Vec3, q: Quat, v: Vec3): Vec3 => {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return set3(
    o,
    v.x + q.w * tx + q.y * tz - q.z * ty,
    v.y + q.w * ty + q.z * tx - q.x * tz,
    v.z + q.w * tz + q.x * ty - q.y * tx,
  );
};
/** Rotates v by the inverse of q into o. o may alias v. */
export const unrotate = (o: Vec3, q: Quat, v: Vec3): Vec3 => {
  const tx = 2 * (-q.y * v.z + q.z * v.y);
  const ty = 2 * (-q.z * v.x + q.x * v.z);
  const tz = 2 * (-q.x * v.y + q.y * v.x);
  return set3(
    o,
    v.x + q.w * tx - q.y * tz + q.z * ty,
    v.y + q.w * ty - q.z * tx + q.x * tz,
    v.z + q.w * tz - q.x * ty + q.y * tx,
  );
};
export const copyQuat = (o: Quat, a: Quat): Quat => {
  o.x = a.x;
  o.y = a.y;
  o.z = a.z;
  o.w = a.w;
  return o;
};
/** Integrates a world-space angular velocity into q. */
export const integrateQuat = (q: Quat, w: Vec3, dt: number): void => {
  const h = dt * 0.5;
  const x = q.x + h * (w.x * q.w + w.y * q.z - w.z * q.y);
  const y = q.y + h * (w.y * q.w + w.z * q.x - w.x * q.z);
  const z = q.z + h * (w.z * q.w + w.x * q.y - w.y * q.x);
  const s = q.w - h * (w.x * q.x + w.y * q.y + w.z * q.z);
  const l = Math.hypot(x, y, z, s);
  q.x = x / l;
  q.y = y / l;
  q.z = z / l;
  q.w = s / l;
};
/** Orientation whose +y is `up` and whose +z points along `yaw` (0 = +z, positive turns to +x). */
export const quatFromYawUp = (o: Quat, yaw: number, up: Vec3): Quat => {
  const f = { x: Math.sin(yaw), y: 0, z: Math.cos(yaw) };
  const d = dot(f, up);
  addScaled(f, up, -d);
  normalize(f);
  const l = cross(vec3(), up, f);
  const m00 = l.x, m10 = l.y, m20 = l.z;
  const m01 = up.x, m11 = up.y, m21 = up.z;
  const m02 = f.x, m12 = f.y, m22 = f.z;
  const tr = m00 + m11 + m22;
  if (tr > 0) {
    const s = 0.5 / Math.sqrt(tr + 1);
    o.w = 0.25 / s;
    o.x = (m21 - m12) * s;
    o.y = (m02 - m20) * s;
    o.z = (m10 - m01) * s;
  } else if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    o.w = (m21 - m12) / s;
    o.x = 0.25 * s;
    o.y = (m01 + m10) / s;
    o.z = (m02 + m20) / s;
  } else if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    o.w = (m02 - m20) / s;
    o.x = (m01 + m10) / s;
    o.y = 0.25 * s;
    o.z = (m12 + m21) / s;
  } else {
    const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
    o.w = (m10 - m01) / s;
    o.x = (m02 + m20) / s;
    o.y = (m12 + m21) / s;
    o.z = 0.25 * s;
  }
  return o;
};
/** Heading of q's +z axis. */
export const yawOf = (q: Quat): number =>
  Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
