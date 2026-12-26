import { describe, expect, it } from 'vitest';
import { baseOf, MIRRORED } from '@/features/tracks';
import { entry, race, REPORT, run, trackFor } from './race.testkit';

// The other way round a lap takes as long: nothing in the cars, the drivers or the ground favours one hand.

const LAPS = 3;

describe.each(MIRRORED.map((t) => t.id))('on %s', (id) => {
  it('laps like on the track as built', () => {
    const best = (trackId: string): number => {
      const track = trackFor(trackId);
      const s = race(track, [entry(track, 'skitter', 'electric', 3)], { kind: 'laps', laps: LAPS });
      run(s, 180);
      const car = s.competitors[0];
      expect(car?.lap).toBe(LAPS);
      expect(car?.resets).toBeLessThanOrEqual(1);
      return Math.min(...(car?.lapTimes ?? []));
    };
    const [there, back] = [best(baseOf(id)), best(id)];
    if (REPORT) console.log(id.padEnd(24), there.toFixed(2), back.toFixed(2), `${((back / there - 1) * 100).toFixed(1)}%`);
    expect(Math.abs(back / there - 1)).toBeLessThan(0.04);
  });

  it('is raced by a full field without a pile-up', () => {
    const track = trackFor(id);
    const s = race(track, Array.from({ length: 6 }, (_, i) => entry(track, 'quadrel', i % 2 ? 'nitro' : 'electric', i)), { kind: 'laps', laps: LAPS });
    run(s, 240);
    const calls = s.competitors.reduce((n, c) => n + c.resets, 0);
    if (REPORT) console.log(id.padEnd(24), 'calls', calls);
    expect(s.competitors.every((c) => c.lap === LAPS)).toBe(true);
    expect(calls).toBeLessThanOrEqual(6);
  });
});
