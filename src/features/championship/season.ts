import { DRIVERS, type ResultRow } from '@/features/race';
import type { OwnSeries } from './own-series';
import { OWN_SERIES, ownDef, parseOwnSeries } from './own-series';
import { CHAMPIONSHIPS } from './series';
import type { ChampionshipDef, ChampionshipState, Stage, Standing } from './types';

/** The five club regulars and the player, who is always the last driver. */
export const PLAYER = DRIVERS.length;
const FIELD = PLAYER + 1;
const POINTS = [10, 8, 6, 5, 4, 3] as const;
const LEGS = 3;

interface Tally {
  points: number;
  wins: number;
  /** How often each place was taken, winner first, for count-back. */
  places: number[];
  /** Place in the latest round, 0 before the first. */
  last: number;
}

/** Everything a season in progress needs, in a form that can be saved as it is. */
export interface Season {
  defId: string;
  seed: number;
  playerName: string;
  round: number;
  stage: Stage;
  /** Driver numbers in grid order, empty before qualifying. */
  grid: number[];
  /** Finishing order of each leg of the current round. */
  legs: number[][];
  tallies: Tally[];
  /** The player's own series as it stood when it began, for that series only. */
  own?: OwnSeries;
}

export const defOf = (season: Season): ChampionshipDef => {
  if (season.own) return ownDef(season.own, season.round);
  const def = CHAMPIONSHIPS.find((d) => d.id === season.defId);
  if (!def) throw new Error(`unknown championship ${season.defId}`);
  return def;
};

export const startSeason = (def: ChampionshipDef, seed: number, own?: OwnSeries): Season => ({
  ...(own && { own }),
  defId: def.id,
  seed,
  playerName: 'You',
  round: 0,
  stage: 'qualifying',
  grid: [],
  legs: [],
  tallies: Array.from({ length: FIELD }, () => ({ points: 0, wins: 0, places: new Array<number>(FIELD).fill(0), last: 0 })),
});

export const isOver = (season: Season): boolean => season.round >= defOf(season).rounds.length;

const nameOf = (season: Season, driver: number): string => DRIVERS[driver]?.name ?? season.playerName;

/** Driver numbers, best first. Ties go to more wins, then count-back, then the latest round. */
export const ranking = (season: Season): number[] => {
  const low = defOf(season).scoring === 'legs';
  return season.tallies
    .map((_, i) => i)
    .sort((a, b) => {
      const x = season.tallies[a] as Tally;
      const y = season.tallies[b] as Tally;
      const points = low ? x.points - y.points : y.points - x.points;
      if (points !== 0) return points;
      if (x.wins !== y.wins) return y.wins - x.wins;
      for (let p = 0; p < FIELD; p++) {
        const d = (y.places[p] ?? 0) - (x.places[p] ?? 0);
        if (d !== 0) return d;
      }
      return x.last - y.last || a - b;
    });
};

const addPlace = (tally: Tally, place: number): void => {
  tally.places[place - 1] = (tally.places[place - 1] ?? 0) + 1;
  tally.last = place;
  if (place === 1) tally.wins++;
};

const closeRound = (season: Season): void => {
  season.round++;
  season.stage = 'qualifying';
  season.grid = [];
  season.legs = [];
};

/** Best two of the three legs count: 1 point for winning a leg, 2 for second, and so on. */
const rankLegs = (season: Season): { driver: number; places: number[]; total: number }[] => {
  const scores = season.tallies.map((_, driver) => {
    const places = season.legs.map((order) => {
      const at = order.indexOf(driver);
      return at < 0 ? FIELD + 1 : at + 1;
    });
    const sorted = [...places].sort((a, b) => a - b);
    return { driver, places, total: (sorted[0] ?? 0) + (sorted[1] ?? 0), best: sorted[0] ?? 0, latest: places[places.length - 1] ?? 0 };
  });
  return scores.sort((a, b) => a.total - b.total || a.best - b.best || a.latest - b.latest);
};

const scoreLegs = (season: Season): void => {
  rankLegs(season).forEach((s, i) => {
    const tally = season.tallies[s.driver] as Tally;
    tally.points += s.total;
    addPlace(tally, i + 1);
  });
};

/** Which driver a result row belongs to, -1 for a stranger. */
const driverOf = (row: ResultRow): number => (row.isPlayer ? PLAYER : DRIVERS.findIndex((d) => d.name === row.name));

/**
 * Books one session. Returns false, changing nothing, when the rows are not the season's field or the
 * season is over.
 */
export const recordSession = (season: Season, results: readonly ResultRow[]): boolean => {
  if (isOver(season)) return false;
  const rows = [...results].sort((a, b) => a.place - b.place);
  const order = rows.map(driverOf);
  if (order.length !== FIELD || new Set(order).size !== FIELD || order.includes(-1)) return false;

  if (season.stage === 'qualifying') {
    season.grid = order;
    season.stage = 'main';
    return true;
  }
  const def = defOf(season);
  if (def.scoring === 'legs') {
    // A car that never completed a lap gets no placing in that leg.
    season.legs.push(rows.filter((r) => r.laps > 0).map(driverOf));
    if (season.legs.length < LEGS) return true;
    scoreLegs(season);
  } else {
    const fastest = rows.reduce((best, r) => Math.min(best, r.bestLap ?? Infinity), Infinity);
    rows.forEach((r, i) => {
      const tally = season.tallies[order[i] as number] as Tally;
      if (r.laps > 0) tally.points += POINTS[i] ?? 0;
      if (r.bestLap !== null && r.bestLap === fastest) tally.points += 1;
      addPlace(tally, i + 1);
    });
  }
  closeRound(season);
  return true;
};

export const stateOf = (season: Season): ChampionshipState => ({
  def: defOf(season),
  round: season.round,
  stage: season.stage,
  leg: season.legs.length,
  grid: season.grid.map((d) => nameOf(season, d)),
  legs:
    season.legs.length === 0
      ? []
      : rankLegs(season).map((s) => ({ name: nameOf(season, s.driver), isPlayer: s.driver === PLAYER, places: s.places, total: s.total })),
  standings: ranking(season).map((d): Standing => {
    const t = season.tallies[d] as Tally;
    return { name: nameOf(season, d), isPlayer: d === PLAYER, points: t.points, wins: t.wins };
  }),
});

const fail = (what: string): never => {
  throw new Error(`invalid championship save: ${what}`);
};
const record = (v: unknown, what: string): Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : fail(what);
const count = (v: unknown, max: number, what: string): number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : fail(what);
const list = (v: unknown, what: string): unknown[] => (Array.isArray(v) ? v : fail(what));
const drivers = (v: unknown, what: string): number[] => {
  const out = list(v, what).map((d) => count(d, PLAYER, what));
  return new Set(out).size === out.length ? out : fail(what);
};

/** Reads the best places per series. Saves from before they were kept have none. */
export const parseHonours = (data: unknown): Map<string, number> => {
  if (data === undefined) return new Map();
  return new Map(
    Object.entries(record(data, 'honours')).flatMap(([id, place]): [string, number][] =>
      CHAMPIONSHIPS.some((d) => d.id === id) ? [[id, Math.max(1, count(place, FIELD, 'honours'))]] : [],
    ),
  );
};

/** Reads a stored season back, throwing on anything that could not have been written by this game. */
export const parseSeason = (data: unknown): Season => {
  const o = record(data, 'season');
  const own = o['defId'] === OWN_SERIES ? parseOwnSeries(o['own']) : undefined;
  // A layout may be read after this, so the rounds of an own series are counted as they were planned.
  const def = own ? { ...ownDef(own), rounds: own.rounds } : (CHAMPIONSHIPS.find((d) => d.id === o['defId']) ?? fail('unknown championship'));
  const round = count(o['round'], def.rounds.length, 'round');
  const stage = o['stage'] === 'qualifying' || o['stage'] === 'main' ? o['stage'] : fail('stage');
  const grid = drivers(o['grid'], 'grid');
  if (grid.length !== (stage === 'main' ? FIELD : 0)) fail('grid');
  const legs = list(o['legs'], 'legs').map((l) => drivers(l, 'leg'));
  if (legs.length >= LEGS || (legs.length > 0 && (def.scoring !== 'legs' || stage !== 'main'))) fail('legs');
  const playerName = typeof o['playerName'] === 'string' && o['playerName'].length <= 40 ? o['playerName'] : fail('player');
  const tallies = list(o['tallies'], 'tallies').map((value): Tally => {
    const t = record(value, 'tally');
    const places = list(t['places'], 'places').map((n) => count(n, 100, 'places'));
    if (places.length !== FIELD) fail('places');
    return { points: count(t['points'], 10000, 'points'), wins: count(t['wins'], 100, 'wins'), places, last: count(t['last'], FIELD, 'last') };
  });
  if (tallies.length !== FIELD) fail('tallies');
  return { ...(own && { own }), defId: def.id, seed: count(o['seed'], 1e9, 'seed'), playerName, round, stage, grid, legs, tallies };
};
