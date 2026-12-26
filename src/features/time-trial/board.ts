import type { PowerType } from '@/features/powertrain';
import { DRIVERS, localAt } from '@/features/race';
import type { TrackDef } from '@/features/tracks';
import { baseOf, findTrack, TRACKS } from '@/features/tracks';

/** A time on the club's lap board, and what the club pays whoever gets under it first time. */
export interface Mark {
  readonly id: 'newcomer' | 'regular' | 'record';
  readonly name: string;
  readonly time: number;
  /** Nothing on a layout of the player's own, nor on a mirrored one. */
  readonly prize: number;
  /** What it was driven in, and the number on that car. */
  readonly carId: string;
  readonly number: number;
}

/** The two quickest cars of the garage on every ground, the one that holds the track record first. Measured like the times below. */
const QUICKEST: Readonly<Record<string, Readonly<Record<PowerType, readonly [string, string]>>>> = {
  foxhole: { electric: ['quadrel', 'brackish'], nitro: ['quadrel', 'haulaway'] },
  boxwood: { electric: ['needle', 'whippet'], nitro: ['whippet', 'needle'] },
  backyard: { electric: ['haulaway', 'brackish'], nitro: ['haulaway', 'brackish'] },
  saltpan: { electric: ['thunderbox', 'brackish'], nitro: ['brackish', 'thunderbox'] },
  lanternfield: { electric: ['needle', 'whippet'], nitro: ['quadrel', 'whippet'] },
  quayside: { electric: ['needle', 'whippet'], nitro: ['whippet', 'needle'] },
  touchline: { electric: ['quadrel', 'brackish'], nitro: ['quadrel', 'haulaway'] },
  kettledrum: { electric: ['quadrel', 'brackish'], nitro: ['quadrel', 'brackish'] },
  larchhollow: { electric: ['thunderbox', 'brackish'], nitro: ['haulaway', 'brackish'] },
  levelnine: { electric: ['needle', 'whippet'], nitro: ['whippet', 'needle'] },
  ferrisbowl: { electric: ['thunderbox', 'brackish'], nitro: ['brackish', 'thunderbox'] },
};

/** The cars to have at a track. A layout of the player's own lies on the ground of one of the club's. */
export const quickestCars = (track: Pick<TrackDef, 'venue'>, power: PowerType): readonly string[] =>
  QUICKEST[TRACKS.find((t) => t.venue === track.venue)?.id ?? '']?.[power] ?? [];

/**
 * Newcomers' and regulars' times are what they lap in a kit Skitter. The track record takes a better car than that, or
 * a better driver than any of them. Measured with the AI; `championship/trial-marks.testkit.ts` keeps them honest.
 */
const TIMES: Readonly<Record<string, Readonly<Record<PowerType, readonly [number, number, number]>>>> = {
  foxhole: { electric: [25.9, 22.4, 19.6], nitro: [26.4, 22.4, 19.9] },
  boxwood: { electric: [18.2, 15.2, 13.1], nitro: [18.6, 15.3, 13.1] },
  backyard: { electric: [22.9, 19.7, 17.1], nitro: [23.1, 19.8, 17.3] },
  saltpan: { electric: [24.8, 20.9, 18.3], nitro: [25.2, 21, 18.6] },
  lanternfield: { electric: [20.5, 17.3, 15.1], nitro: [20.5, 17.3, 15.1] },
  quayside: { electric: [22.1, 18.3, 15.5], nitro: [22.3, 18.3, 15.5] },
  touchline: { electric: [26.1, 22, 19.4], nitro: [26.6, 22.1, 19.3] },
  kettledrum: { electric: [23.3, 20.2, 17.8], nitro: [23.6, 20.4, 17.9] },
  larchhollow: { electric: [25.9, 21.1, 18.3], nitro: [26, 21.2, 18.5] },
  levelnine: { electric: [22.4, 18.4, 15.5], nitro: [22.6, 18.3, 15.3] },
  ferrisbowl: { electric: [14.6, 12, 10.3], nitro: [14.3, 11.7, 10.2] },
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
  const times = TIMES[baseOf(trackId)]?.[power];
  if (!times) return [...(own.get(ownKey(trackId, power) ?? '') ?? [])];
  const local = localAt(trackId);
  // The mirrored track has the same times, but the club pays for each of them once.
  const paid = (prize: number): number => (baseOf(trackId) === trackId ? prize : 0);
  return [
    { id: 'newcomer', name: 'Newcomers', time: times[0], prize: paid(100), carId: 'skitter', number: 52 },
    { id: 'regular', name: 'Club regulars', time: times[1], prize: paid(250), carId: 'skitter', number: 36 },
    { id: 'record', name: local ? `Track record, ${local}` : 'Track record', time: times[2], prize: paid(600), carId: QUICKEST[baseOf(trackId)]?.[power][0] ?? 'skitter', number: DRIVERS.find((d) => d.name === local)?.number ?? 1 },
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
