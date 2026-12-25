import type { ResultRow, SessionConfig } from '@/features/race';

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

/** The same face for the same name, race after race. */
export const faceOf = (name: string): number => {
  let n = 7;
  for (const letter of name) n = (n * 31 + (letter.codePointAt(0) ?? 0)) % 1_000_003;
  return n;
};
