/** Races between teams of two: who drives with whom, and which team is ahead. */
import type { Brand } from '@/shared';
import { BRANDS, colourGap, createRng } from '@/shared';
import { carById, liveryOf, paintOf } from '@/features/cars';
import type { EntryConfig, ResultRow, Team } from './types';

/** What a place is worth to the team, from the first on. A win counts for more than a step up at the back. */
export const TEAM_POINTS = [10, 8, 6, 5, 4, 3] as const;

export interface TeamStanding {
  readonly team: Team;
  /** 1 = leading. */
  readonly rank: number;
  readonly points: number;
  /** Of its cars, best first. */
  readonly places: readonly number[];
}

/** The teams in order, by the places of their cars. Level on points the one with the car furthest up is ahead. */
export const teamTable = (teams: readonly Team[], placeOf: (car: number) => number): TeamStanding[] =>
  teams
    .map((team) => {
      const places = team.cars.map(placeOf).sort((a, b) => a - b);
      return { team, places, points: places.reduce((sum, p) => sum + (TEAM_POINTS[p - 1] ?? 0), 0) };
    })
    .sort((a, b) => b.points - a.points || (a.places[0] ?? 0) - (b.places[0] ?? 0))
    .map((s, i) => ({ ...s, rank: i + 1 }));

/** The teams after a race. A car that never came round brings nothing. */
export const teamsAfter = (teams: readonly Team[], rows: readonly ResultRow[]): TeamStanding[] =>
  teamTable(teams, (car) => {
    const row = rows.find((r) => r.index === car);
    return row && row.laps > 0 ? row.place : Infinity;
  });

/** The team with this car in it. */
export const teamOf = (teams: readonly Team[], car: number): Team | undefined => teams.find((t) => t.cars.includes(car));

/** Another car in the colours of this one, whatever shape it has. */
const likeMine = ({ carId, look }: EntryConfig, entry: EntryConfig): EntryConfig => {
  const { base, accent, trim } = paintOf(carById(carId), look);
  return { ...entry, look: { ...entry.look, custom: { base, accent, trim }, mask: look.mask ?? liveryOf(carById(carId), look).pattern, sponsor: look.sponsor ?? null } };
};

/** Colours closer than this are mixed up on the map and across the track. */
const DISTINCT = 190;

const inColours = ({ id, paint, ink, bar }: Brand, entry: EntryConfig): EntryConfig => ({ ...entry, look: { ...entry.look, custom: { base: paint, accent: bar, trim: ink }, sponsor: id } });

/**
 * Pairs up a grid of six with the player at the back: the first on it with the last, and so on inwards, so that no team starts ahead of
 * another. Two friends are a team of their own. The others drive for a firm, in its colours.
 */
export const teamUp = (entries: readonly EntryConfig[], seed: number): { readonly entries: EntryConfig[]; readonly teams: Team[] } => {
  const people = entries.flatMap((e, i) => (e.driver === 'ai' ? [] : [i]));
  const rest = entries.map((_, i) => i).filter((i) => !people.includes(i));
  const mine = [...people, ...(people.length === 1 ? rest.splice(0, 1) : [])].sort((a, b) => a - b);
  const player = entries.find((e) => e.driver === 'player');
  const wanted = BRANDS.find((b) => b.id === player?.look.sponsor);
  const rng = createRng(seed);
  const worn = [player ? paintOf(carById(player.carId), player.look).base : '#000000'];
  const teams: Team[] = [{ name: wanted?.name ?? 'Your team', cars: mine }];
  const dressed = [...entries];
  for (const i of mine) {
    const e = dressed[i];
    if (e && player && e.driver !== 'player') dressed[i] = likeMine(player, e);
  }
  while (rest.length > 1) {
    const cars = [rest.shift() ?? 0, rest.pop() ?? 0];
    const free = BRANDS.filter((b) => b !== wanted && !worn.includes(b.paint));
    const clear = free.filter((b) => worn.every((c) => colourGap(c, b.paint) > DISTINCT));
    const firm = rng.pick(clear.length > 0 ? clear : free);
    worn.push(firm.paint);
    teams.push({ name: firm.name, cars });
    for (const i of cars) dressed[i] = inColours(firm, dressed[i] as EntryConfig);
  }
  return { entries: dressed, teams };
};
