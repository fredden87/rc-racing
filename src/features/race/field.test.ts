import { describe, expect, it } from 'vitest';
import type { TrackDef } from '@/features/tracks';
import { TRACKS } from '@/features/tracks';
import { bestChassis, bestTire, createField, DRIVERS, localAt } from './index';

const SEEDS = Array.from({ length: 60 }, (_, i) => 1000 + i * 97);
const best = (track: TrackDef, seed: number): string => createField(track, null, 5, seed).reduce((a, b) => (b.skill > a.skill ? b : a)).name;
const [track] = TRACKS as [TrackDef];

describe('the club regulars', () => {
  it('are often the best at home, and nobody is the best every day', () => {
    for (const def of TRACKS) {
      const days = SEEDS.map((seed) => best(def, seed));
      for (const d of DRIVERS) expect(days.filter((n) => n === d.name).length, `${d.name} on ${def.id}`).toBeLessThan(SEEDS.length * 0.75);
      const local = localAt(def.id);
      if (local) expect(days.filter((n) => n === local).length, `${local} at home`).toBeGreaterThan(SEEDS.length * 0.3);
    }
  });

  it('keep their form from the heat to the main', () => {
    const skills = (): number[] => createField(track, null, 5, 7).map((e) => e.skill);
    expect(skills()).toEqual(skills());
  });

  it('draw lots for the grid, but bring a fixed order to a series', () => {
    const poles = new Set(SEEDS.map((seed) => createField(track, null, 5, seed, { lots: true })[0]?.name));
    expect(poles.size).toBe(DRIVERS.length);
    const duels = new Set(SEEDS.map((seed) => createField(track, null, 1, seed, { lots: true })[0]?.name));
    expect(duels.size).toBe(DRIVERS.length);
    for (const seed of SEEDS) expect(createField(track, null, 5, seed).map((e) => e.name)).toEqual(DRIVERS.map((d) => d.name));
  });
});

describe('the tyre for a track', () => {
  it('is another one on clay, in the loose and on asphalt, so that every set is worth its price', () => {
    const picks = Object.fromEntries(TRACKS.map((t) => [t.id, bestTire(t)]));
    expect(picks).toMatchObject({ foxhole: 'pin', boxwood: 'pin', backyard: 'block', saltpan: 'block', lanternfield: 'slick' });
  });

  it('comes with a chassis: stiff and low on carpet, soft and high in the pit, the kit on clay', () => {
    const picks = Object.fromEntries(TRACKS.map((t) => [t.id, bestChassis(t)]));
    expect(picks).toMatchObject({ foxhole: 'Kit springs and height', boxwood: 'Stiff and low', saltpan: 'Soft and high' });
  });
});
