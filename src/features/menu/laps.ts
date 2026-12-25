/** Reads a driver's laps the way a club's timing sheet does: average, consistency, and what cost the most. No DOM here. */
import type { LapLog, ResultRow } from '@/features/race';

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

export interface ChartLine {
  /** Index of the car in the entry list, which is its place on the grid. */
  readonly index: number;
  /** Its place on the grid and at the end of every lap it completed. */
  readonly places: readonly number[];
}

/** Every car's place at the end of every lap, as on the chart a timing crew prints. For races from a grid: there one clock counts for all. */
export const lapChart = (rows: readonly Pick<ResultRow, 'index' | 'lapLog'>[]): ChartLine[] => {
  const cars = [...rows].sort((a, b) => a.index - b.index);
  const past = cars.map(({ lapLog }) => {
    let at = 0;
    return lapLog.map((l) => (at += l.time));
  });
  return cars.map((car, i) => ({
    index: car.index,
    places: [i + 1, ...(past[i] ?? []).map((at, lap) => 1 + past.filter((other, k) => k !== i && (other[lap] ?? Infinity) < at).length)],
  }));
};

/** The lap that won or lost a driver the most places, null when no lap moved them by two or more. */
export const turningPoint = (places: readonly number[]): { readonly lap: number; readonly gained: number } | null => {
  let best: { lap: number; gained: number } | null = null;
  for (let lap = 1; lap < places.length; lap++) {
    const gained = (places[lap - 1] ?? 0) - (places[lap] ?? 0);
    if (Math.abs(gained) >= 2 && Math.abs(gained) > Math.abs(best?.gained ?? 0)) best = { lap, gained };
  }
  return best;
};
