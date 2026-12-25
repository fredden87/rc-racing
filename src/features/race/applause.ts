import { clamp01 } from '@/shared';

/** Metres between a car's middle and the ground from which it counts as flying. */
const OFF_THE_GROUND = 0.22;
/** Flights shorter than this get no applause, s. */
const FLIGHT = 0.42;
const REST = 7;

export interface Applause {
  /**
   * How loud the crowd gets this frame, 0 for not at all. `heights` are the cars' heights over the ground, `place` the
   * place of the driver everybody watches, null while places say nothing.
   */
  update(dt: number, heights: ArrayLike<number>, place: number | null): number;
}

/** What the crowd likes to see between start and finish: long flights, and the player getting past somebody. */
export const createApplause = (cars: number): Applause => {
  const air = new Float32Array(cars);
  let rest = 4;
  let last: number | null = null;
  return {
    update: (dt, heights, place) => {
      rest = Math.max(0, rest - dt);
      let strength = 0;
      for (let i = 0; i < cars; i++) {
        if ((heights[i] ?? 0) > OFF_THE_GROUND) {
          air[i] = (air[i] ?? 0) + dt;
          continue;
        }
        const flown = air[i] ?? 0;
        air[i] = 0;
        if (flown > FLIGHT) strength = Math.max(strength, clamp01(flown * 0.9 - 0.1));
      }
      if (place !== null && last !== null && place < last) strength = Math.max(strength, place === 1 ? 0.6 : 0.3);
      last = place;
      if (rest > 0 || strength === 0) return 0;
      rest = REST;
      return strength;
    },
  };
};
