import { describe, expect, it } from 'vitest';
import { TRACKS } from '@/features/tracks';
import { entry, race, REPORT, run, trackFor } from './race.testkit';

// How drivers of different skill spread out and find their place in a field.

describe.each(TRACKS.map((t) => t.id))('an easy field on %s', (id) => {
  it('spreads the newcomers out, so there is somebody to race at every level', () => {
    const track = trackFor(id);
    const s = race(track, [0, 1, 2, 3, 4].map((i) => entry(track, 'skitter', i % 2 ? 'nitro' : 'electric', i)), { kind: 'time', seconds: 150 }, 'easy');
    run(s, 230);
    const best = s.competitors.map((c) => c.bestLap ?? Infinity);
    if (REPORT) console.log(id.padEnd(14), 'newcomers', best.map((t) => t.toFixed(1)).join(' '), 'marshals', s.competitors.map((c) => c.resets).join(' '));
    // The weakest first. They used to lap within a few percent of each other, far ahead of any beginner.
    const quickest = Math.min(...best);
    expect((best[0] ?? 0) / quickest).toBeGreaterThan(1.2);
    expect((best[0] ?? 0) / quickest).toBeLessThan(1.5);
    expect((best[2] ?? 0) / quickest).toBeGreaterThan(1.06);
    expect(s.competitors.reduce((sum, c) => sum + c.resets, 0)).toBeLessThanOrEqual(2);
  });
});

describe('a better driver', () => {
  it('lets the better driver through from the back of the grid', () => {
    const track = trackFor('foxhole');
    const places = [5, 6, 7, 8, 9, 10].map((seed) => {
      const entries = Array.from({ length: 6 }, (_, i) => ({ ...entry(track, 'quadrel', 'electric', i), skill: i === 5 ? 2 : 0.2 }));
      const s = race(track, entries, { kind: 'time', seconds: 300 }, 'medium', seed);
      run(s, 420);
      return s.results().find((r) => r.index === 5)?.place ?? 6;
    });
    if (REPORT) console.log('from the back', places.join(' '));
    // Before drivers pushed to get past, it came third or worse on average.
    expect(places.reduce((a, b) => a + b, 0) / places.length).toBeLessThanOrEqual(2.5);
  }, 60_000);
});

describe('drivers in company', () => {
  /** Laps that lost over a second on the driver's usual one, as a share, and calls for a marshal, over a few races. */
  const troubles = () => {
    const track = trackFor('foxhole');
    let laps = 0;
    let lost = 0;
    let marshals = 0;
    for (const seed of [31, 62, 93]) {
      const s = race(track, Array.from({ length: 6 }, (_, i) => entry(track, 'skitter', i % 2 ? 'nitro' : 'electric', i)), { kind: 'time', seconds: 180 }, 'easy', seed);
      run(s, 260);
      for (const c of s.competitors) {
        const flying = c.lapTimes.slice(1);
        const usual = [...flying].sort((a, b) => a - b)[flying.length >> 1] ?? 0;
        laps += flying.length;
        lost += flying.filter((t) => t > usual + 1).length;
        marshals += c.resets;
      }
    }
    if (REPORT) console.log('lost laps', lost, 'of', laps, 'marshals', marshals);
    return { share: lost / laps, marshals };
  };

  it('throw a lap away now and then, and keep the marshals busy without being hopeless', () => {
    const easy = troubles();
    // Before drivers had lapses not one lap in fifty was lost, and marshals stood idle.
    expect(easy.share).toBeGreaterThan(0.05);
    expect(easy.share).toBeLessThan(0.3);
    expect(easy.marshals).toBeGreaterThan(0);
    expect(easy.marshals).toBeLessThan(18);
  }, 60_000);
});
