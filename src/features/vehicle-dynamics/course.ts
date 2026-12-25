import type { Vehicle } from './types';

/** Upside down the nose points back the way it came: in the air a car that turns over for show is on the course it flies. */
export const inTrick = (car: Vehicle): boolean => car.assists.tricks === true && car.airTime > 0.1 && Math.hypot(car.velocity.x, car.velocity.z) > 1;

/** Where a car is going, as a yaw angle: where it points, or where it flies while it turns over. */
export const courseOf = (car: Vehicle): number => (inTrick(car) ? Math.atan2(car.velocity.x, car.velocity.z) : car.yaw);
