/** Reads a driver's laps the way a club's timing sheet does: average, consistency, and what cost the most. No DOM here. */
import type { LapLog } from '@/features/race';

/** Fewer laps than this say nothing about consistency. */
const ENOUGH = 3;
/** This share over the average, and a lap stands out as slow. */
const SLOW = 0.04;

export interface LapReport {
  /** Mean of the laps that count: not the first, which starts from rest, nor laps with a stop or a marshal. */
  readonly average: number | null;
  /** 100 less the spread of those laps as a share of the average. Null with too few of them. */
  readonly consistency: number | null;
  /** The lap that lost the most on the average, for whatever reason. */
  readonly worst: { readonly lap: number; readonly loss: number; readonly note: LapLog['note'] } | null;
}

export const isSlow = (time: number, average: number | null): boolean => average !== null && time > average * (1 + SLOW);

export const readLaps = (laps: readonly LapLog[]): LapReport => {
  const counted = laps.filter((l, i) => i > 0 && l.note === 'clean').map((l) => l.time);
  if (counted.length === 0) return { average: null, consistency: null, worst: null };
  const average = counted.reduce((a, b) => a + b, 0) / counted.length;
  const spread = Math.sqrt(counted.reduce((a, t) => a + (t - average) ** 2, 0) / counted.length);
  let worst: LapReport['worst'] = null;
  laps.forEach((l, i) => {
    if (i > 0 && isSlow(l.time, average) && l.time - average > (worst?.loss ?? 0)) worst = { lap: i + 1, loss: l.time - average, note: l.note };
  });
  return { average, consistency: counted.length < ENOUGH ? null : Math.max(0, 100 * (1 - spread / average)), worst };
};
