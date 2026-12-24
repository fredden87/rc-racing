import { describe, expect, it } from 'vitest';
import { formatTime } from '@/shared';
import { CARS } from '@/features/cars';
import { TRACKS } from '@/features/tracks';
import { entry, race, REPORT, run, trackFor } from './race.testkit';

// Every car in both versions, alone on every track.

describe.each(TRACKS.map((t) => t.id))('on %s', (id) => {
  it.each(CARS.flatMap((c) => (['electric', 'nitro'] as const).map((power) => [c.id, power] as const)))(
    '%s %s drives three laps alone',
    (carId, power) => {
      const track = trackFor(id);
      const s = race(track, [entry(track, carId, power, 3)], { kind: 'laps', laps: 3 });
      run(s, 180);
      const car = s.competitors[0];
      if (REPORT)
        console.log(id.padEnd(14), carId.padEnd(11), power.padEnd(9), car?.lapTimes.map((t) => formatTime(t, 2)).join(' '), 'resets', car?.resets);
      expect(car?.lap).toBe(3);
      expect(car?.resets).toBeLessThanOrEqual(1);
    },
  );
});
