import { describe, expect, it } from 'vitest';
import { colourGap } from '@/shared';
import { trackById } from '@/features/tracks';
import { defaultSetup, carById } from '@/features/cars';
import { createField } from './field';
import { teamTable, teamUp } from './teams';
import type { EntryConfig } from './types';

const player: EntryConfig = { name: 'You', driver: 'player', carId: 'skitter', power: 'electric', setup: defaultSetup(carById('skitter')), look: { livery: 'tangerine', custom: null, number: 7, sponsor: 'owl' }, skill: 0 };
const field = (seed: number): EntryConfig[] => createField(trackById('foxhole'), player, 5, seed, { lots: true });

describe('teams of two', () => {
  it('start with the same chances: their grid places add up to the same', () => {
    const { teams } = teamUp(field(3), 3);
    expect(teams.map((t) => t.cars.reduce((a, b) => a + b, 0))).toEqual([5, 5, 5]);
    expect(teams[0]?.cars).toEqual([0, 5]);
    expect(new Set(teams.flatMap((t) => t.cars)).size).toBe(6);
  });

  it('wear the same colours, and the player keeps their own', () => {
    for (let seed = 1; seed < 20; seed++) {
      const { entries, teams } = teamUp(field(seed), seed);
      expect(entries[5]).toEqual(player);
      expect(entries[0]?.look.custom?.base).toBe(carById('skitter').liveries.find((l) => l.id === 'tangerine')?.base);
      for (const { cars } of teams) expect(new Set(cars.map((c) => entries[c]?.look.sponsor)).size).toBe(1);
      const [a, b, c] = teams.map((t) => entries[t.cars[0] ?? 0]?.look.custom?.base ?? '');
      for (const [x, y] of [[a, b], [b, c], [a, c]]) expect(colourGap(x ?? '', y ?? '')).toBeGreaterThan(150);
      // No other team drives for the firm that has signed the player.
      expect(new Set(teams.map((t) => t.name)).size).toBe(3);
      expect(teams[0]?.name).toBe('Night Owl Cells');
    }
  });

  it('puts two friends in one team', () => {
    const entries = [...field(2).slice(0, 4), player, { ...player, driver: 'guest' as const, name: 'Player 2' }];
    const { teams } = teamUp(entries, 2);
    expect(teams.map((t) => t.cars)).toEqual([[4, 5], [0, 3], [1, 2]]);
  });

  it('go by points for their places, and level on points by their best car', () => {
    const teams = [{ name: 'A', cars: [0, 1] }, { name: 'B', cars: [2, 3] }, { name: 'C', cars: [4, 5] }];
    // A is second and fourth, B first and last, C third and fifth.
    const places = [2, 4, 6, 1, 3, 5];
    const table = teamTable(teams, (i) => places[i] ?? 0);
    expect(table.map((t) => [t.team.name, t.rank, t.points])).toEqual([['B', 1, 13], ['A', 2, 13], ['C', 3, 10]]);
    expect(table[0]?.places).toEqual([1, 6]);
  });
});
