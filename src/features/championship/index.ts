import type { Slice } from '@/shared';
import { defineService } from '@/shared';
import type { Difficulty } from '@/features/ai-drivers';
import type { EntryConfig, ResultRow, SessionConfig } from '@/features/race';
import type { TimeOfDay } from '@/features/tracks';

export interface ChampionshipDef {
  readonly id: string;
  readonly name: string;
  readonly blurb: string;
  readonly difficulty: Difficulty;
  readonly rounds: readonly { readonly trackId: string; readonly laps: number; readonly time: TimeOfDay }[];
  /** Credits for first, second and third overall. */
  readonly prizes: readonly [number, number, number];
}
export interface Standing {
  readonly name: string;
  readonly isPlayer: boolean;
  readonly points: number;
  readonly wins: number;
}
export interface ChampionshipState {
  readonly def: ChampionshipDef;
  /** Index of the round to race next. Equals rounds.length when it is over. */
  readonly round: number;
  readonly standings: readonly Standing[];
}
export interface Championships {
  readonly defs: readonly ChampionshipDef[];
  readonly active: ChampionshipState | null;
  begin(id: string): void;
  /** Configuration of the next round with the player in the given car. The same rivals race every round. */
  nextRace(player: EntryConfig, assists: SessionConfig['assists']): SessionConfig;
  /** Adds the points of a finished round. */
  record(results: readonly ResultRow[]): void;
  abandon(): void;
}
export const ChampionshipService = defineService<Championships>('championship');

export const championshipSlice: Slice = {
  id: 'championship',
  register: (ctx) => {
    ctx.services.provide(ChampionshipService, {
      defs: [],
      active: null,
      begin: () => undefined,
      nextRace: () => {
        throw new Error('no championship is running');
      },
      record: () => undefined,
      abandon: () => undefined,
    });
  },
};
