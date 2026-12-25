import { FIXED_DT, wrapAngle } from '@/shared';
import type { VehicleBody } from '@/features/vehicle-dynamics';

interface Spot {
  readonly x: number;
  readonly z: number;
}

export interface Crossing {
  /** How far along the route it got, 0..1, and how long that took. */
  readonly share: number;
  readonly seconds: number;
  /** Times it had to back off, and whether it fell over. */
  readonly reverses: number;
  readonly rolled: boolean;
}

/** Somebody with patience: follows the route at a walk, and backs off for another go where the car stands still. */
export const crawl = (car: VehicleBody, route: readonly Spot[], limit = 300, throttle = 0.38, each?: (time: number) => void): Crossing => {
  let at = 0;
  let still = 0;
  let back = 0;
  let reverses = 0;
  let time = 0;
  const near = { x: car.position.x, z: car.position.z };
  while (time < limit) {
    // The nearest point of the route ahead, and one half a car further on to steer for.
    for (let i = at; i < Math.min(route.length, at + 14); i++) {
      const [a, b] = [route[i], route[at]];
      if (a && b && Math.hypot(a.x - car.position.x, a.z - car.position.z) < Math.hypot(b.x - car.position.x, b.z - car.position.z)) at = i;
    }
    if (at >= route.length - 3) return { share: 1, seconds: time, reverses, rolled: false };
    if (car.upright < 0.2) return { share: at / route.length, seconds: time, reverses, rolled: true };
    const aim = route[Math.min(route.length - 1, at + 4)] ?? near;
    const err = wrapAngle(Math.atan2(aim.x - car.position.x, aim.z - car.position.z) - car.yaw);
    if (back > 0) {
      back -= FIXED_DT;
      Object.assign(car.input, { throttle: 0, brake: 0.6, steer: Math.max(-1, Math.min(1, err * 2)) });
      still = 0;
    } else {
      Object.assign(car.input, { throttle: Math.min(1, throttle + still * 0.3), brake: 0, steer: Math.max(-1, Math.min(1, -err * 2.2)) });
      if (Math.hypot(car.position.x - near.x, car.position.z - near.z) > 0.05) {
        near.x = car.position.x;
        near.z = car.position.z;
        still = 0;
      } else still += FIXED_DT;
      if (still > 2.4) {
        back = 1;
        reverses++;
      }
    }
    car.step(FIXED_DT);
    time += FIXED_DT;
    each?.(time);
  }
  return { share: at / route.length, seconds: time, reverses, rolled: false };
};
