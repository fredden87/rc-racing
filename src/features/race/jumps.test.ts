import { describe, expect, it } from 'vitest';
import { FIXED_DT } from '@/shared';
import { buildCar, carById, defaultSetup } from '@/features/cars';
import type { LinePoint, Projection } from '@/features/tracks';
import { buildTrack, TRACKS } from '@/features/tracks';

/** Metres before the lip where the car is let go, square to it. */
const RUN = 1.4;

describe.each(TRACKS.map((t) => [t.id, t] as const))('jumps of %s', (_, def) => {
  it('land a car on the track when it leaves the lip straight, at any speed it can bring', () => {
    const track = buildTrack(def);
    const { center } = track;
    const spec = carById('skitter');
    const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
    const at: Projection = { s: 0, offset: 0, distance: 0 };
    for (const jump of track.jumps)
      for (const speed of [6, 8, 10, 12]) {
        const car = buildCar(spec, 'electric', defaultSetup(spec), track.ground, track.barriers);
        center.at(jump.takeoff, p);
        const { tx, tz } = p;
        car.place(p.x - tx * RUN, p.z - tz * RUN, Math.atan2(tx, tz));
        car.held = false;
        car.velocity.x = tx * speed;
        car.velocity.z = tz * speed;
        car.input.throttle = 0.3;
        let flew = false;
        let landed = false;
        for (let i = 0; i < 1.6 / FIXED_DT && !landed; i++) {
          car.step(FIXED_DT);
          if (car.airTime > 0.08) flew = true;
          landed = flew && car.airTime === 0;
        }
        const where = `${jump.takeoff.toFixed(0)} m at ${speed} m/s`;
        expect(landed, where).toBe(true);
        center.project(car.position.x, car.position.z, at, jump.takeoff);
        center.at(at.s, p);
        expect(Math.abs(at.offset), where).toBeLessThan(p.half);
      }
  });
});
