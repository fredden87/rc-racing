import { describe, expect, it } from 'vitest';
import { createEventBus, FIXED_DT } from '@/shared';
import type { Difficulty } from '@/features/ai-drivers';
import type { TrackDef } from '@/features/tracks';
import { buildTrack, TRACKS } from '@/features/tracks';
import { bestChassis, bestTire, createField, createSession, DRIVERS, localAt } from './index';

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

  it('are known by their colours, on any track and in any car', () => {
    const paints = (seed: number): (string | undefined)[] => createField(track, null, 5, seed, { openClass: true }).map((e) => e.look.custom?.base);
    expect(new Set(paints(1)).size).toBe(DRIVERS.length);
    expect(paints(2)).toEqual(paints(1));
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

describe('easy, medium and hard', () => {
  it.each(['foxhole', 'boxwood'])('join up on %s: the last of one field laps about as the first of the field below', (id) => {
    const def = TRACKS.find((t) => t.id === id) ?? track;
    const built = buildTrack(def);
    /** Mean lap of the quickest and the slowest regular, over two race days. */
    const ends = (difficulty: Difficulty): { first: number; last: number } => {
      const sum = { first: 0, last: 0 };
      const days = SEEDS.slice(0, 2);
      for (const seed of days) {
        const s = createSession(
          {
            mode: 'quick',
            trackId: id,
            time: 'noon',
            limit: { kind: 'time', seconds: 75 },
            start: 'grid',
            difficulty,
            seed,
            assists: { steering: 0.5, stability: 0.5 },
            entries: createField(def, null, 5, seed),
          },
          createEventBus(),
          null,
          built,
        );
        for (let i = 0; i < 200 / FIXED_DT && s.phase !== 'finished'; i++) s.step(FIXED_DT);
        const laps = s.competitors.map((c) => c.lapTimes.reduce((a, b) => a + b, 0) / c.lapTimes.length);
        sum.first += Math.min(...laps) / days.length;
        sum.last += Math.max(...laps) / days.length;
      }
      return sum;
    };
    const [easy, medium, hard] = [ends('easy'), ends('medium'), ends('hard')];
    for (const [below, above] of [[easy, medium], [medium, hard]] as const) {
      expect(above.first).toBeLessThan(below.first * 0.98);
      expect(above.last / below.first).toBeGreaterThan(0.92);
      expect(above.last / below.first).toBeLessThan(1.05);
    }
  }, 60_000);
});

describe('the tyre for a track', () => {
  it('is another one on clay, in the loose and on asphalt, so that every set is worth its price', () => {
    const picks = Object.fromEntries(TRACKS.map((t) => [t.id, bestTire(t)]));
    expect(picks).toMatchObject({ foxhole: 'pin', boxwood: 'pin', backyard: 'block', saltpan: 'block', lanternfield: 'slick', quayside: 'slick', touchline: 'pin', larchhollow: 'block', kettledrum: 'pin' });
  });

  it('comes with a chassis: stiff and low on carpet, soft and high in the pit, the kit on clay', () => {
    const picks = Object.fromEntries(TRACKS.map((t) => [t.id, bestChassis(t)]));
    expect(picks).toMatchObject({ foxhole: 'Kit springs and height', boxwood: 'Stiff and low', saltpan: 'Soft and high' });
  });
});
