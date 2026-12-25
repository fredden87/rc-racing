import { createRng } from '@/shared';
import type { EntryConfig, Roster, SessionConfig } from '@/features/race';
import { createField } from '@/features/race';
import type { TimeOfDay } from '@/features/tracks';
import { JUMP_YARD } from '@/features/tracks';

export const RUN_SECONDS = 90;

/** Who jumps on the same evening: the better the player's best run, the better the company. */
export interface Level {
  readonly name: string;
  readonly roster: Roster;
  /** What the weakest and the strongest of them score on an ordinary day. */
  readonly scores: readonly [low: number, high: number];
  /** The best run with which one belongs here. */
  readonly from: number;
  /** Credits for the first three. */
  readonly purse: readonly [number, number, number];
}
export const LEVELS: readonly [Level, ...Level[]] = [
  { name: 'Newcomers', roster: 'newcomers', scores: [350, 1300], from: 0, purse: [90, 60, 30] },
  { name: 'Club members', roster: 'members', scores: [1100, 2600], from: 1300, purse: [160, 110, 60] },
  { name: 'Regulars', roster: 'regulars', scores: [2200, 4300], from: 2600, purse: [280, 190, 110] },
];
export const levelFor = (best: number): Level => LEVELS.findLast((l) => best >= l.from) ?? LEVELS[0];

/** Somebody who has already had their go. */
export interface Rival {
  readonly name: string;
  readonly number: number;
  readonly carId: string;
  readonly score: number;
}

/** The five who went before the player, best first. The same seed gives the same evening. */
export const rivalsOf = (level: Level, seed: number): Rival[] => {
  const rng = createRng(seed);
  const [low, high] = level.scores;
  return createField(JUMP_YARD, null, 5, seed, { roster: level.roster, openClass: true })
    .map((e, i) => {
      // One in each fifth of the range, so that there is always somebody next to beat.
      const share = (4 - i + rng.range(0.1, 0.9)) / 5;
      return { name: e.name, number: e.look.number, carId: e.carId, score: 5 * Math.round((low + (high - low) * share) / 5) };
    })
    .sort((a, b) => b.score - a.score);
};

/** A minute and a half in the yard, alone or with a friend. */
export const freestyleRun = (entries: readonly EntryConfig[], time: TimeOfDay, assists: SessionConfig['assists'], seed: number): SessionConfig => ({
  mode: 'freestyle',
  title: 'Freestyle',
  trackId: JUMP_YARD.id,
  time,
  limit: { kind: 'time', seconds: RUN_SECONDS },
  start: 'grid',
  difficulty: 'easy',
  seed,
  assists,
  entries,
});
