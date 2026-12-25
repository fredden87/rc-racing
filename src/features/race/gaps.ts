/** The book of the timing loop: when each car passed each gate, and so how far apart any two of them are. */
import type { Chase, Gap } from './types';

export interface GapBook {
  /** A car passed its next timing gate at this time on its clock. */
  pass(index: number, clock: number): void;
  /** Null until the car has passed a gate, or while it is ahead of the leader's record. */
  gap(index: number, leader: number, now: number): Gap | null;
  /** The same between any two cars, with what became of it since the same gate a lap ago. */
  chase(rear: number, front: number, now: number): Chase | null;
}

export const createGapBook = (gatesPerLap: number): GapBook => {
  const times: number[][] = [];
  const book: GapBook = {
    pass: (index, clock) => {
      (times[index] ??= []).push(clock);
    },
    chase: (rear, front, now) => {
      const gap = book.gap(rear, front, now);
      if (!gap) return null;
      const at = (times[rear]?.length ?? 0) - 1 - gatesPerLap;
      const mine = times[rear]?.[at];
      const theirs = times[front]?.[at];
      // Whoever was in front a lap ago: a gap that has changed sides has grown from below nothing.
      return { ...gap, trend: gap.laps > 0 || mine === undefined || theirs === undefined ? null : gap.seconds - (mine - theirs) };
    },
    gap: (index, leader, now) => {
      const mine = times[index];
      const theirs = times[leader];
      if (!mine || !theirs || mine.length === 0 || mine.length > theirs.length) return null;
      const at = mine.length - 1;
      // A car still short of its next gate is at least as far behind as the leader's passing there is ago.
      const waiting = now - (theirs[at + 1] ?? now);
      return {
        laps: Math.floor((theirs.length - mine.length) / gatesPerLap),
        seconds: Math.max(0, (mine[at] ?? 0) - (theirs[at] ?? 0), waiting),
      };
    },
  };
  return book;
};
