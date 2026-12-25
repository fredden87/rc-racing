import type { PowerType } from '@/features/powertrain';
import { DRIVERS, localAt } from '@/features/race';
import { findTrack } from '@/features/tracks';

/** A time on the club's lap board, and what the club pays whoever gets under it first time. */
export interface Mark {
  readonly id: 'newcomer' | 'regular' | 'record';
  readonly name: string;
  readonly time: number;
  /** Nothing on a layout of the player's own. */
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
  touchline: { electric: 'quadrel', nitro: 'quadrel' },
  kettledrum: { electric: 'quadrel', nitro: 'quadrel' },
  larchhollow: { electric: 'haulaway', nitro: 'haulaway' },
};

/**
 * Newcomers' and regulars' times are what they lap in a kit Skitter. The track record takes a better car than that, or
 * a better driver than any of them. Measured with the AI; `championship/trial-marks.testkit.ts` keeps them honest.
 */
const TIMES: Readonly<Record<string, Readonly<Record<PowerType, readonly [number, number, number]>>>> = {
  foxhole: { electric: [25.9, 22.5, 19.9], nitro: [26.4, 22.4, 19.9] },
  boxwood: { electric: [18.4, 15.5, 14], nitro: [18.8, 15.5, 14] },
  backyard: { electric: [22.4, 19.4, 17.1], nitro: [22.6, 19.4, 17.3] },
  saltpan: { electric: [24.5, 20.6, 18.3], nitro: [25.2, 20.6, 18.3] },
  lanternfield: { electric: [20.6, 17.5, 15.4], nitro: [20.6, 17.5, 15.5] },
  quayside: { electric: [22.2, 18.5, 15.2], nitro: [22.4, 18.4, 15.1] },
  touchline: { electric: [26, 22, 18.8], nitro: [26.4, 22, 18.8] },
  kettledrum: { electric: [23.3, 20.2, 17.8], nitro: [23.6, 20.4, 17.9] },
  larchhollow: { electric: [25.4, 20.8, 18.3], nitro: [25.6, 21, 18.7] },
};

/** Boards of the player's own layouts, by shape and power: club members have to drive there first, see `own-marks.ts`. */
const own = new Map<string, readonly Mark[]>();
const ownKey = (trackId: string, power: PowerType): string | null => {
  const shape = findTrack(trackId)?.shape;
  return shape === undefined ? null : `${shape}|${power}`;
};
export const keepMarks = (trackId: string, power: PowerType, marks: readonly Mark[]): void => {
  const key = ownKey(trackId, power);
  if (key !== null) own.set(key, marks);
};
/** Whether this is a layout of the player's own that nobody has a time on yet. */
export const isUntried = (trackId: string, power: PowerType): boolean => {
  const key = ownKey(trackId, power);
  return key !== null && !own.has(key);
};

/** Slowest first. Empty for a track without a board. */
export const marksOf = (trackId: string, power: PowerType): Mark[] => {
  const times = TIMES[trackId]?.[power];
  if (!times) return [...(own.get(ownKey(trackId, power) ?? '') ?? [])];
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
