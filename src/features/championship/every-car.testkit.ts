import { describe, expect, it } from 'vitest';
import { CARS } from '@/features/cars';
import type { PowerType } from '@/features/powertrain';
import { entry, race, REPORT, run, trackFor } from './race.testkit';

// `balance.test.ts` weighs nitro against electric over whole races with two cars. This one asks less, but of every car on every track:
// a car that spins at the same place each lap with one of its motors shows up here.

/** Mean of the flying laps of a slow, a middling and a quick club regular. */
const pace = (trackId: string, carId: string, power: PowerType): number => {
  const track = trackFor(trackId);
  const laps = [0, 2, 4].flatMap((i) => {
    const s = race(track, [entry(track, carId, power, i)], { kind: 'laps', laps: 4 });
    run(s, 140);
    return s.competitors[0]?.lapTimes.slice(1) ?? [];
  });
  expect(laps.length, `${carId} ${power} finishes`).toBe(9);
  return laps.reduce((sum, t) => sum + t, 0) / laps.length;
};

export const everyCarTests = (tracks: readonly string[]): void => {
  describe('every car', () => {
    it.each(tracks)('is worth driving with either motor on %s', (id) => {
      for (const { id: car } of CARS) {
        const gap = pace(id, car, 'nitro') / pace(id, car, 'electric') - 1;
        if (REPORT) console.log('either motor', id.padEnd(13), car.padEnd(11), `${(gap * 100).toFixed(1)}%`);
        expect(Math.abs(gap), car).toBeLessThan(0.05);
      }
    });
  });
};
