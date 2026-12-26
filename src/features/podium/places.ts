import type { EntryConfig, ResultRow, SessionConfig } from '@/features/race';
import { formatTime } from '@/shared';
import type { Placing } from './types';

/** Somebody on a step: which car is theirs and what the caption says of them. */
export interface Honoured {
  readonly index: number;
  readonly name: string;
  readonly isPlayer: boolean;
  readonly note: string;
}

type Finish = Pick<ResultRow, 'index' | 'place' | 'laps'>;

/** Who stands on the podium after a race, winner first. */
export const podiumRows = <R extends Finish>(config: Pick<SessionConfig, 'start' | 'limit'>, rows: readonly R[]): R[] => {
  // A heat only sets the grid, and practice has no winner.
  if (config.start === 'staggered' || config.limit.kind === 'open' || rows.length < 2) return [];
  return rows.filter((r) => r.place <= 3 && r.laps > 0).sort((a, b) => a.place - b.place);
};

/** The ceremony is a reward: it takes somebody at the controls who is on the podium and has beaten at least one car. */
export const earnsCeremony = (config: Pick<SessionConfig, 'start' | 'limit'>, rows: readonly Finish[], drivers: readonly number[]): boolean =>
  podiumRows(config, rows).some((r) => drivers.includes(r.index) && r.place < rows.length);

export const raceHonours = (rows: readonly ResultRow[]): Honoured[] =>
  rows.map((r) => ({ index: r.index, name: r.name, isPlayer: r.isPlayer, note: r.time === null ? `${r.laps} laps` : `${r.laps} / ${formatTime(r.time, 1)}` }));

/** The first three of a series, by the cars they have in its last race. Empty unless the player is one of them. */
export const seriesHonours = (standings: readonly Placing[], entries: readonly Pick<EntryConfig, 'name' | 'driver'>[]): Honoured[] => {
  const top = standings.slice(0, 3);
  if (!top.some((s) => s.isPlayer)) return [];
  return top.flatMap((s) => {
    const index = entries.findIndex((e) => (s.isPlayer ? e.driver === 'player' : e.driver === 'ai' && e.name === s.name));
    return index < 0 ? [] : [{ index, name: entries[index]?.name ?? s.name, isPlayer: s.isPlayer, note: `${s.points} points` }];
  });
};

/** The same face for the same name, race after race. */
export const faceOf = (name: string): number => {
  let n = 7;
  for (const letter of name) n = (n * 31 + (letter.codePointAt(0) ?? 0)) % 1_000_003;
  return n;
};
