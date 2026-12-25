import { defineEvent, defineService } from '@/shared';
import type { Difficulty } from '@/features/ai-drivers';
import type { EntryConfig, RaceLimit, ResultRow, SessionConfig } from '@/features/race';
import type { Weather } from '@/features/surfaces';
import type { TimeOfDay } from '@/features/tracks';
import type { OwnSeries } from './own-series';

export interface ChampionshipRound {
  readonly trackId: string;
  readonly time: TimeOfDay;
  /** Dry when left out. The forecast is printed with the round, so that the tyres can be there in time. */
  readonly weather?: Weather;
  /** The staggered heat that sets the grid. */
  readonly qualifying: RaceLimit;
  /** The main, or each of the three A main legs. */
  readonly limit: RaceLimit;
}

/**
 * 'points': one main per round, 10-8-6-5-4-3 and one more for the fastest lap, highest total wins.
 * 'legs': three A main legs, the best two count, 1 point for a win and 2 for second, lowest wins.
 */
export type Scoring = 'points' | 'legs';

export interface ChampionshipDef {
  readonly id: string;
  readonly name: string;
  readonly blurb: string;
  readonly difficulty: Difficulty;
  readonly scoring: Scoring;
  readonly rounds: readonly ChampionshipRound[];
  /** The only cars that may enter, all in one race. Without it everybody drives the player's kind. */
  readonly cars?: readonly string[];
  /** Credits for first, second and third overall. */
  readonly prizes: readonly [number, number, number];
}

/** Whether a car may enter the series. */
export const mayEnter = ({ cars }: Pick<ChampionshipDef, 'cars'>, carId: string): boolean => cars?.includes(carId) ?? true;

export interface Standing {
  readonly name: string;
  readonly isPlayer: boolean;
  readonly points: number;
  /** Rounds won. */
  readonly wins: number;
}

/** How one driver stands in a round of three legs. */
export interface LegScore {
  readonly name: string;
  readonly isPlayer: boolean;
  /** Points of each leg run so far: 1 for a win, one more than the field for no lap at all. */
  readonly places: readonly number[];
  /** The best two together. Lowest leads. */
  readonly total: number;
}

export type Stage = 'qualifying' | 'main';

export interface ChampionshipState {
  readonly def: ChampionshipDef;
  /** Index of the round to race next. Equals rounds.length when it is over. */
  readonly round: number;
  /** Best first. */
  readonly standings: readonly Standing[];
  /** The next session of the round. */
  readonly stage: Stage;
  /** A main leg to run next, from 0. Always 0 where a round has a single main. */
  readonly leg: number;
  /** Names in the order qualifying put them on the grid. Empty before qualifying. */
  readonly grid: readonly string[];
  /** The round so far, best first. Empty until its first leg has been run. */
  readonly legs: readonly LegScore[];
}

export interface Championships {
  readonly defs: readonly ChampionshipDef[];
  readonly active: ChampionshipState | null;
  /** The player's own series as planned. Start it with `begin(OWN_SERIES)`. */
  readonly plan: OwnSeries;
  setPlan(plan: OwnSeries): void;
  /** The player's best overall place in a series, null when it was never raced to its end. */
  best(id: string): number | null;
  begin(id: string): void;
  /** Configuration of the next session with the player in the given car. The same rivals race every round. */
  nextRace(player: EntryConfig, assists: SessionConfig['assists']): SessionConfig;
  /**
   * Takes the result of the session nextRace described: a grid from qualifying, points from a main.
   * Ignored when another season has been started or loaded since.
   */
  record(results: readonly ResultRow[]): void;
  abandon(): void;
}

export const ChampionshipService = defineService<Championships>('championship');
/** The last round has been scored. `place` is the player's overall position, 1 = champion. */
export const ChampionshipFinished = defineEvent<{ def: ChampionshipDef; place: number; prize: number }>('championship.finished');
