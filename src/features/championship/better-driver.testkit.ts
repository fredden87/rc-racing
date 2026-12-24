import { describe, expect, it } from 'vitest';
import { entry, race, REPORT, run, trackFor } from './race.testkit';

// Six long races, three to a file, as files run side by side. Both halves have to hold.

export const betterDriverTests = (seeds: readonly number[]): void => {
  describe('a better driver', () => {
  it(`lets the better driver through from the back of the grid, races ${seeds.join(' ')}`, () => {
    const track = trackFor('foxhole');
    const places = seeds.map((seed) => {
      const entries = Array.from({ length: 6 }, (_, i) => ({ ...entry(track, 'quadrel', 'electric', i), skill: i === 5 ? 2 : 0.2 }));
      const s = race(track, entries, { kind: 'time', seconds: 300 }, 'medium', seed);
      run(s, 420);
      return s.results().find((r) => r.index === 5)?.place ?? 6;
    });
    if (REPORT) console.log('from the back', places.join(' '));
    // Before drivers pushed to get past, it came third or worse on average.
    expect(places.reduce((a, b) => a + b, 0) / places.length).toBeLessThanOrEqual(2.5);
  }, 180_000);
});
};
