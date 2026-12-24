import type { Vec3 } from '@/shared';
import { set3, vec3 } from '@/shared';
import type { VehicleBody } from './vehicle';

const ra = vec3();
const rb = vec3();
const va = vec3();
const vb = vec3();
const n = vec3();
const j = vec3();
const point = vec3();

const forward = (v: VehicleBody, out: Vec3): void => {
  const q = v.rotation;
  const x = 2 * (q.x * q.z + q.w * q.y);
  const z = 1 - 2 * (q.x * q.x + q.y * q.y);
  const l = Math.hypot(x, z) || 1;
  set3(out, x / l, 0, z / l);
};
const fa = vec3();
const fb = vec3();

/**
 * Car against car, as three discs along each body. Only the deepest pair counts and the impulse is
 * purely horizontal, so cars lean on each other without climbing or being launched.
 */
export const collideVehicles = (cars: readonly VehicleBody[]): void => {
  for (let i = 0; i < cars.length; i++)
    for (let k = i + 1; k < cars.length; k++) {
      const a = cars[i] as VehicleBody;
      const b = cars[k] as VehicleBody;
      const ha = a.params.hull;
      const hb = b.params.hull;
      const range = ha.halfLength + hb.halfLength;
      if (Math.abs(a.position.x - b.position.x) > range || Math.abs(a.position.z - b.position.z) > range) continue;
      if (Math.abs(a.position.y - b.position.y) > Math.max(ha.roof - ha.floor, hb.roof - hb.floor) * 0.8) continue;
      forward(a, fa);
      forward(b, fb);
      const reachA = ha.halfLength - ha.halfWidth;
      const reachB = hb.halfLength - hb.halfWidth;
      const sum = ha.halfWidth + hb.halfWidth;
      let best = 0;
      for (let p = -1; p <= 1; p++)
        for (let q = -1; q <= 1; q++) {
          const dx = a.position.x + fa.x * reachA * p - b.position.x - fb.x * reachB * q;
          const dz = a.position.z + fa.z * reachA * p - b.position.z - fb.z * reachB * q;
          const d = Math.hypot(dx, dz);
          if (sum - d <= best || d < 1e-5) continue;
          best = sum - d;
          set3(n, dx / d, 0, dz / d);
          set3(ra, fa.x * reachA * p - n.x * ha.halfWidth, 0, fa.z * reachA * p - n.z * ha.halfWidth);
          set3(rb, fb.x * reachB * q + n.x * hb.halfWidth, 0, fb.z * reachB * q + n.z * hb.halfWidth);
        }
      if (best <= 0) continue;
      const ma = a.held ? 0 : 1 / a.params.mass;
      const mb = b.held ? 0 : 1 / b.params.mass;
      if (ma + mb === 0) continue;
      const push = (best * 0.35) / (ma + mb);
      a.position.x += n.x * push * ma;
      a.position.z += n.z * push * ma;
      b.position.x -= n.x * push * mb;
      b.position.z -= n.z * push * mb;
      a.velocityAt(ra, va);
      b.velocityAt(rb, vb);
      const closing = (va.x - vb.x) * n.x + (va.z - vb.z) * n.z;
      if (closing >= 0) continue;
      const m = (-1.15 * closing) / (a.inverseMassAt(ra, n) + b.inverseMassAt(rb, n));
      // Spin from a tap is softened: real shells flex and slide past each other.
      set3(ra, ra.x * 0.5, 0, ra.z * 0.5);
      set3(rb, rb.x * 0.5, 0, rb.z * 0.5);
      if (!a.held) a.applyImpulse(ra, set3(j, n.x * m, 0, n.z * m));
      if (!b.held) b.applyImpulse(rb, set3(j, -n.x * m, 0, -n.z * m));
      if (closing < -0.4) {
        set3(point, a.position.x + ra.x * 2, a.position.y, a.position.z + ra.z * 2);
        a.onContact?.('car', -closing, point);
        b.onContact?.('car', -closing, point);
      }
    }
};
