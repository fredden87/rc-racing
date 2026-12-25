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
    // Through its chain of hairpins the line is worth most: whoever is new there has yet to find it, or a beginner has nobody to race.
    if (id === 'boxwood') expect((best[0] ?? 0) / quickest).toBeGreaterThan(1.39);
    expect((best[2] ?? 0) / quickest).toBeGreaterThan(1.06);
    expect(s.competitors.reduce((sum, c) => sum + c.resets, 0)).toBeLessThanOrEqual(2);
  });
});
