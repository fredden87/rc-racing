import { describe, expect, it } from 'vitest';
import { CARS } from '@/features/cars';
import { TRACKS } from '@/features/tracks';
import { entry, race, REPORT, run, trackFor } from './race.testkit';

// Mixed fields must not need a marshal at every turn.

describe.each(TRACKS.map((t) => t.id))('on %s', (id) => {
  it.each(['medium', 'hard'] as const)('leaves the marshals almost nothing to do in a %s field', (difficulty) => {
    const track = trackFor(id);
    const entries = CARS.map((c, i) => entry(track, c.id, i % 2 ? 'nitro' : 'electric', i));
    const s = race(track, entries, { kind: 'laps', laps: 4 }, difficulty);
    run(s, 240);
    const resets = s.competitors.map((c) => c.resets);
    if (REPORT) console.log(id.padEnd(14), 'marshals', difficulty, resets.join(' '));
    expect(resets.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(2);
  });
});
