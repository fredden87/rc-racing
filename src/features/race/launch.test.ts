import { describe, expect, it } from 'vitest';
import { FIXED_DT, wrapAngle } from '@/shared';
import { buildCar, CARS, defaultSetup } from '@/features/cars';
import { buildTrack, TRACKS } from '@/features/tracks';
import { bestTire } from './index';

// Full trigger off the grid with the wheel straight and the default assists: no car may throw itself
// off the track. The surfaces are bumpy, so a small wander is part of the deal.
describe.each(TRACKS.map((t) => [t.id, t] as const))('a launch on %s', (_id, def) => {
  const track = buildTrack(def);
  it.each(CARS.flatMap((c) => (['electric', 'nitro'] as const).map((power) => [c.id, power, c] as const)))('goes straight in the %s %s', (_car, power, spec) => {
    for (const slot of track.grid) {
      const car = buildCar(spec, power, { ...defaultSetup(spec), tire: bestTire(spec, def) }, track.ground, track.barriers);
      car.assists.steering = 0.5;
      car.assists.stability = 0.5;
      car.powertrain.startWarm();
      car.place(slot.x, slot.z, slot.yaw);
      for (let i = 0; i < 0.6 / FIXED_DT; i++) car.step(FIXED_DT);
      car.input.throttle = 1;
      for (let i = 0; i < 4 / FIXED_DT && Math.hypot(car.position.x - slot.x, car.position.z - slot.z) < 7; i++) car.step(FIXED_DT);
      expect(Math.hypot(car.position.x - slot.x, car.position.z - slot.z)).toBeGreaterThan(6.9);
      expect(Math.abs(wrapAngle(car.yaw - slot.yaw)) * (180 / Math.PI)).toBeLessThan(12);
    }
  });
});
