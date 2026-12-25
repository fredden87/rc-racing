import { describe, expect, it } from 'vitest';
import { CARS, isRoadCar } from '@/features/cars';
import { TRACKS } from '@/features/tracks';
import { entry, race, REPORT, run, trackFor } from './race.testkit';

// Mixed fields must not need a marshal at every turn.

describe.each(TRACKS.map((t) => t.id))('on %s', (id) => {
  it.each(['medium', 'hard'] as const)('leaves the marshals almost nothing to do in a %s field', (difficulty) => {
    const track = trackFor(id);
    // Six on the grid, of the cars that can enter here.
    const smooth = ['asphalt', 'carpet'].includes(track.def.surface);
    const cars = CARS.filter((c) => smooth || !isRoadCar(c)).slice(-6);
    const entries = Array.from({ length: 6 }, (_, i) => entry(track, cars[i % cars.length]?.id ?? '', i % 2 ? 'nitro' : 'electric', i));
    const s = race(track, entries, { kind: 'laps', laps: 4 }, difficulty);
    run(s, 240);
    const resets = s.competitors.map((c) => c.resets);
    if (REPORT) console.log(id.padEnd(14), 'marshals', difficulty, resets.join(' '));
    expect(resets.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(2);
  });
});
