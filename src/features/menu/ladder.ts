/** The mains of a big meeting: the first two of each move up to the back of the next one. No DOM here. */
import type { Difficulty } from '@/features/ai-drivers';
import type { ResultRow, Roster, SessionConfig } from '@/features/race';

export interface Rung {
  readonly name: string;
  /** Who is entered here, and how well they drive. */
  readonly roster: Roster;
  readonly difficulty: Difficulty;
  /** What moving up out of this main pays. */
  readonly prize: number;
}

/** From the bottom up. The regulars of the club are in the last. */
export const RUNGS = [
  { name: 'C main', roster: 'newcomers', difficulty: 'easy', prize: 50 },
  { name: 'B main', roster: 'members', difficulty: 'medium', prize: 100 },
  { name: 'A main', roster: 'regulars', difficulty: 'hard', prize: 0 },
] as const satisfies readonly Rung[];

/** How many move up from a main. */
export const MOVE_UP: number = 2;

/** Those who move up, winner first. A car that never came round goes nowhere. */
const movers = (rows: readonly ResultRow[]): ResultRow[] => rows.filter((r) => r.place <= MOVE_UP && r.laps > 0).sort((a, b) => a.place - b.place);

/** The next main with those who move up behind its own field, or null when the player is not one of them. */
export const moveUp = (raced: SessionConfig, rows: readonly ResultRow[], next: SessionConfig): SessionConfig | null => {
  const up = movers(rows);
  if (!up.some((r) => r.isPlayer)) return null;
  const own = next.entries.filter((e) => e.driver === 'ai');
  return { ...next, entries: [...own, ...up.flatMap((r) => raced.entries[r.index] ?? [])] };
};
