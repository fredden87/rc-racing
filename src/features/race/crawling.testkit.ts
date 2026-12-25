import { clamp, FIXED_DT, wrapAngle } from '@/shared';
import type { VehicleBody } from '@/features/vehicle-dynamics';

export interface Spot {
  readonly x: number;
  readonly z: number;
}

export interface Pilot {
  /** Works the sticks for one step. */
  drive(car: VehicleBody): void;
  /** How far along the route it is, 0..1. */
  readonly share: number;
  readonly reverses: number;
}

/** Somebody with patience: follows a route at a walk, and backs off for another go where the car stands still. */
export const createPilot = (route: readonly Spot[], throttle: number): Pilot => {
  let at = 0;
  let still = 0;
  let back = 0;
  let reverses = 0;
  let near: { x: number; z: number } | null = null;
  const gap = (car: VehicleBody, i: number): number => {
    const p = route[i];
    return p ? Math.hypot(p.x - car.position.x, p.z - car.position.z) : Infinity;
  };
  return {
    get share() {
      return at >= route.length - 3 ? 1 : at / route.length;
    },
    get reverses() {
      return reverses;
    },
    drive: (car) => {
      near ??= { x: car.position.x, z: car.position.z };
      for (let i = at; i < Math.min(route.length, at + 14); i++) if (gap(car, i) < gap(car, at)) at = i;
      // Set back by hand to a gate further behind.
      if (gap(car, at) > 1) for (let i = 0; i < at; i++) if (gap(car, i) < gap(car, at)) at = i;
      const aim = route[Math.min(route.length - 1, at + 4)] ?? near;
      const astray = wrapAngle(Math.atan2(aim.x - car.position.x, aim.z - car.position.z) - car.yaw);
      if (back > 0) {
        back -= FIXED_DT;
        still = 0;
        Object.assign(car.input, { throttle: 0, brake: 0.6, steer: clamp(astray * 2, -1, 1) });
        return;
      }
      Object.assign(car.input, { throttle: Math.min(1, throttle + still * 0.3), brake: 0, steer: clamp(-astray * 2.2, -1, 1) });
      if (Math.hypot(car.position.x - near.x, car.position.z - near.z) > 0.05) {
        near = { x: car.position.x, z: car.position.z };
        still = 0;
      } else still += FIXED_DT;
      if (still <= 2.4) return;
      back = 1;
      reverses++;
    },
  };
};

export interface Crossing {
  readonly share: number;
  readonly seconds: number;
  readonly reverses: number;
  readonly rolled: boolean;
}

/** Lets the pilot drive until the end, the first fall or the time limit. */
export const crawl = (car: VehicleBody, route: readonly Spot[], limit = 300, throttle = 0.38): Crossing => {
  const pilot = createPilot(route, throttle);
  let time = 0;
  while (time < limit && pilot.share < 1 && car.upright > 0.2) {
    pilot.drive(car);
    car.step(FIXED_DT);
    time += FIXED_DT;
  }
  return { share: pilot.share, seconds: time, reverses: pilot.reverses, rolled: car.upright <= 0.2 };
};
