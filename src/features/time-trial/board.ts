import type { PowerType } from '@/features/powertrain';
import { DRIVERS, localAt } from '@/features/race';

/** A time on the club's lap board, and what the club pays whoever gets under it first time. */
export interface Mark {
  readonly id: 'newcomer' | 'regular' | 'record';
  readonly name: string;
  readonly time: number;
  readonly prize: number;
  /** What it was driven in, and the number on that car. */
  readonly carId: string;
  readonly number: number;
}

/** The car the track record was set in: quick there, though not always the quickest money can buy. */
const RECORD_CARS: Readonly<Record<string, Readonly<Record<PowerType, string>>>> = {
  foxhole: { electric: 'quadrel', nitro: 'quadrel' },
  boxwood: { electric: 'quadrel', nitro: 'quadrel' },
  backyard: { electric: 'haulaway', nitro: 'haulaway' },
  saltpan: { electric: 'brackish', nitro: 'brackish' },
  lanternfield: { electric: 'quadrel', nitro: 'quadrel' },
  quayside: { electric: 'needle', nitro: 'needle' },
};

/**
 * Newcomers' and regulars' times are what they lap in a kit Skitter. The track record takes a better car than that, or
 * a better driver than any of them. Measured with the AI; `trial-marks.test.ts` keeps them honest.
 */
const TIMES: Readonly<Record<string, Readonly<Record<PowerType, readonly [number, number, number]>>>> = {
  foxhole: { electric: [26.2, 22.6, 19.9], nitro: [27.8, 22.5, 19.9] },
  boxwood: { electric: [18.4, 15.5, 14], nitro: [18.8, 15.5, 14] },
  backyard: { electric: [24.6, 21.1, 18.7], nitro: [24.9, 21.2, 19.3] },
  saltpan: { electric: [24.1, 20.3, 17.8], nitro: [24.3, 20.4, 17.8] },
  lanternfield: { electric: [21.6, 18.3, 15.7], nitro: [21.7, 18.2, 15.7] },
  quayside: { electric: [22.2, 18.5, 15.2], nitro: [22.4, 18.4, 15.1] },
};

/** Slowest first. Empty for a track without a board. */
export const marksOf = (trackId: string, power: PowerType): Mark[] => {
  const times = TIMES[trackId]?.[power];
  if (!times) return [];
  const local = localAt(trackId);
  return [
    { id: 'newcomer', name: 'Newcomers', time: times[0], prize: 100, carId: 'skitter', number: 52 },
    { id: 'regular', name: 'Club regulars', time: times[1], prize: 250, carId: 'skitter', number: 36 },
    { id: 'record', name: local ? `Track record, ${local}` : 'Track record', time: times[2], prize: 600, carId: RECORD_CARS[trackId]?.[power] ?? 'skitter', number: DRIVERS.find((d) => d.name === local)?.number ?? 1 },
  ];
};

/** The marks a new best lap gets under that the best lap before it did not. */
export const newlyBeaten = (marks: readonly Mark[], time: number, previous: number | null): Mark[] =>
  marks.filter((m) => time < m.time && (previous === null || previous >= m.time));

/** How many of the marks a best lap is under. */
export const beaten = (marks: readonly Mark[], best: number | null): number =>
  best === null ? 0 : marks.filter((m) => best < m.time).length;

/** The next mark to go for, null once the track record has fallen. */
export const nextMark = (marks: readonly Mark[], best: number | null): Mark | null => marks.find((m) => best === null || best >= m.time) ?? null;
