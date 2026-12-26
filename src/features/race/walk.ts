import type { VehicleBody } from '@/features/vehicle-dynamics';

/** What a key gives a crawler at first: a quick walk is too quick to place a wheel. */
const EASY = 0.55;
/** Slower than this with the trigger pulled, the car is up against something, m/s. */
const STUCK = 0.15;
/** How fast the thumb squeezes on there, and lets go once the car moves, per second. */
const SQUEEZE = 0.4;
const EASE = 2;

/**
 * For the pedals that are only on or off. Among boulders the trigger sets the speed, and a key would always ask for all
 * of it: so it asks for a walk, and for more only while the car does not get anywhere.
 */
export const createWalk = () => {
  let more = 0;
  return (car: VehicleBody, dt: number): void => {
    const { input } = car;
    const stuck = input.throttle > 0.5 && car.forwardSpeed < STUCK;
    more = stuck ? Math.min(1 - EASY, more + SQUEEZE * dt) : Math.max(0, more - EASE * dt);
    input.throttle *= EASY + more;
    input.brake *= EASY;
  };
};
