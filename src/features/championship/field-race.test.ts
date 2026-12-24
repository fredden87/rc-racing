import { describe, expect, it } from 'vitest';
import { formatTime } from '@/shared';
import { TRACKS } from '@/features/tracks';
import { entry, race, REPORT, run, trackFor } from './race.testkit';

// Whole races with AI drivers only. They live here because the drivers' own slice may not know the race.

describe.each(TRACKS.map((t) => t.id))('on %s', (id) => {
  it('gets a field of six to the flag', () => {
    const track = trackFor(id);
    const entries = [0, 1, 2, 3, 4, 5].map((i) => entry(track, i < 3 ? 'quadrel' : 'haulaway', i % 2 ? 'nitro' : 'electric', i));
    const s = race(track, entries, { kind: 'laps', laps: 3 }, 'hard');
    run(s, 240);
    if (REPORT)
      console.log(id.padEnd(14), 'field', s.competitors.map((c) => `${formatTime(c.bestLap, 2)}/${c.resets}`).join(' '));
    expect(s.phase).toBe('finished');
    for (const c of s.competitors) {
      expect(c.finished).toBe(true);
      expect(c.resets).toBeLessThanOrEqual(3);
    }
  });
});
