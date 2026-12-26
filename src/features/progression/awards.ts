import { ordinal } from '@/shared';
import type { ResultRow, SessionConfig } from '@/features/race';
import { teamsAfter } from '@/features/race';
import type { Mark } from '@/features/time-trial';
import type { LineItem } from './types';

const PER_LAP = 6;
const MAX_PAID_LAPS = 40;
const DIFFICULTY_BONUS = { easy: 0, medium: 0.25, hard: 0.6 } as const;
const DIFFICULTY_LABEL = { easy: 'Easy', medium: 'Medium', hard: 'Hard' } as const;

export interface RaceOutcome {
  readonly config: Pick<SessionConfig, 'difficulty' | 'start' | 'teams'>;
  readonly results: readonly ResultRow[];
  /** Marshal calls of the player's car. */
  readonly resets: number;
  /** First finished race at this track. */
  readonly newTrack: boolean;
  readonly trackName: string;
}

/** What a quick or championship race pays the player, line by line. */
export const raceAwards = ({ config, results, resets, newTrack, trackName }: RaceOutcome): LineItem[] => {
  const me = results.find((r) => r.isPlayer);
  if (!me || me.laps === 0) return [];
  const items: LineItem[] = [];
  const add = (label: string, amount: number): void => {
    if (amount > 0) items.push({ label, amount: Math.round(amount) });
  };
  const rivals = results.length - 1;
  const laps = Math.min(me.laps, MAX_PAID_LAPS) * PER_LAP;
  const lapsLabel = `${me.laps} ${me.laps === 1 ? 'lap' : 'laps'} completed`;

  // A heat only sets the grid: the money is in the main.
  if (config.start === 'staggered') {
    add(lapsLabel, laps);
    if (rivals > 0 && me.place === 1) add('Top qualifier', 60);
    return items;
  }
  // Short sprints pay less than long races, so they cannot be farmed.
  const length = Math.min(1.5, Math.max(0.35, me.laps / 6));
  if (me.time === null) {
    // Still out there when the race closed: the place counts, the extras are for those who took the flag.
    add(`Classified ${ordinal(me.place)} of ${results.length}`, (60 + 35 * (results.length - me.place)) * length);
    add(lapsLabel, laps);
    return items;
  }
  const win = rivals > 0 && me.place === 1 ? 80 : 0;
  const purse = (60 + 35 * (results.length - me.place) + win) * length;
  add(`Finished ${ordinal(me.place)} of ${results.length}`, purse);
  add(lapsLabel, laps);
  if (rivals === 0) return items;
  add(`${DIFFICULTY_LABEL[config.difficulty]} opponents`, (purse + laps) * DIFFICULTY_BONUS[config.difficulty]);
  if (config.teams && teamsAfter(config.teams, results)[0]?.team.cars.includes(me.index)) add('Your team won', 80);
  if (newTrack) add(`First finish at ${trackName}`, 150);
  const best = me.bestLap;
  if (best !== null && results.every((r) => r.bestLap === null || best <= r.bestLap)) add('Fastest lap of the race', 60);
  if (me.penalty === 0 && resets === 0) add('Clean race: no penalty, no marshal', 50);
  return items;
};

/** Every mark on the lap board pays once: when the best lap first gets under it. */
export const markAwards = (beaten: readonly Mark[]): LineItem[] => beaten.map((m) => ({ label: `Lap board: ${m.name}`, amount: m.prize }));

/** The series prize, when the player's final place earns one. */
export const prizeAward = (series: string, place: number, prize: number): LineItem | null =>
  prize > 0 ? { label: `${series}: ${ordinal(place)} overall`, amount: prize } : null;

export const trialAward = (time: number, previous: number | null): LineItem | null => {
  if (previous === null) return { label: 'First time on the board', amount: 40 };
  return time < previous ? { label: 'New trial record', amount: 80 } : null;
};
