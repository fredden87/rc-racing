import { describe, expect, it } from 'vitest';
import { carById, defaultSetup } from '@/features/cars';
import type { PowerType } from '@/features/powertrain';
import type { EntryConfig } from '@/features/race';
import { bestTire } from '@/features/race';
import type { TireId, Weather } from '@/features/surfaces';
import { TRACKS, weathersOf } from '@/features/tracks';
import { entry, race, REPORT, run, trackFor } from './race.testkit';

// Racing on after a shower: slower where water lies on hard ground, with other tyres, and fair to both kinds of car.

const OUTDOORS = TRACKS.filter((t) => weathersOf(t).includes('wet')).map((t) => t.id);

const lapOf = (id: string, power: PowerType, tire: TireId, weather: Weather): number => {
  const track = trackFor(id);
  const times = [0, 2, 4].map((i) => {
    const e: EntryConfig = { ...entry(track, 'quadrel', power, i), setup: { ...defaultSetup(carById('quadrel')), tire } };
    const s = race(track, [e], { kind: 'laps', laps: 4 }, 'medium', 21, weather);
    run(s, 140);
    const laps = s.competitors[0]?.lapTimes.slice(1) ?? [];
    return laps.reduce((sum, t) => sum + t, 0) / laps.length;
  });
  return times.reduce((sum, t) => sum + t, 0) / times.length;
};

describe('a race after rain', () => {
  it.each(OUTDOORS)('is another race on %s', (id) => {
    const { def } = trackFor(id);
    const [dry, wet] = [bestTire(def), bestTire(def, 'wet')];
    const lap = { dry: lapOf(id, 'electric', dry, 'dry'), electric: lapOf(id, 'electric', wet, 'wet'), nitro: lapOf(id, 'nitro', wet, 'wet') };
    if (REPORT) console.log('wet', id.padEnd(13), `${dry} ${lap.dry.toFixed(2)}, ${wet} ${lap.electric.toFixed(2)}, nitro ${lap.nitro.toFixed(2)}`);
    // Wet sand holds better than dry; anything else costs time, but never so much that it is another sport.
    const slower = lap.electric / lap.dry - 1;
    expect(slower).toBeGreaterThan(id === 'saltpan' ? -0.03 : 0.02);
    expect(slower).toBeLessThan(0.15);
    expect(Math.abs(lap.nitro / lap.electric - 1)).toBeLessThan(0.03);
    // The tyres named as the quickest are.
    if (wet !== dry) expect(lapOf(id, 'electric', dry, 'wet')).toBeGreaterThan(lap.electric);
  });

  it('brings a full field home', () => {
    const track = trackFor('foxhole');
    const field = [0, 1, 2, 3, 4, 5].map((i): EntryConfig => ({ ...entry(track, 'skitter', i % 2 ? 'nitro' : 'electric', i), setup: { ...defaultSetup(carById('skitter')), tire: bestTire(track.def, 'wet') } }));
    const s = race(track, field, { kind: 'laps', laps: 4 }, 'medium', 21, 'wet');
    run(s, 200);
    expect(s.competitors.every((c) => c.finished)).toBe(true);
    expect(s.competitors.reduce((sum, c) => sum + c.resets, 0)).toBeLessThanOrEqual(4);
  });
});
