import type { BrandId } from '@/shared';
import type { Difficulty } from '@/features/ai-drivers';
import type { PowerType } from '@/features/powertrain';
import type { ResultRow } from '@/features/race';
import { surfaceAt, surfaceIndex } from '@/features/surfaces';
import type { TimeOfDay } from '@/features/tracks';
import { indoors, trackById } from '@/features/tracks';

/** What is known about a main before it starts. */
export interface Entered {
  readonly trackId: string;
  readonly time: TimeOfDay;
  readonly difficulty: Difficulty;
  readonly power: PowerType;
  /** Cars in the race, the player's too. */
  readonly cars: number;
}

/** A main the player has driven. */
export interface Driven extends Entered {
  readonly results: readonly ResultRow[];
  /** The player's place on the grid, 1 in front. */
  readonly grid: number;
  readonly marshals: number;
}

export interface Firm {
  readonly id: BrandId;
  /** What the firm says about itself. */
  readonly pitch: string;
  /** Which mains count, to go after "Counts:". */
  readonly scope: string;
  /** What has to happen in them, to go after "Wanted:". `rival` is who the deal names. */
  readonly task: (rival: string) => string;
  /** The same in as few words as a display over the race has room for. */
  readonly brief: (rival: string) => string;
  /** The same as a line on the pay slip. */
  readonly paid: string;
  /** Mains it takes to meet the deal. Out of `RACES`. */
  readonly need: number;
  readonly pay: number;
  readonly bonus: number;
  /** The lowest place on the club ranking the firm talks to. */
  readonly rank: number;
  /** Why a race would not count, or null. */
  outside(race: Entered): string | null;
  /** Whether a race that is over was one the deal is about, when that shows on the day only. */
  readonly onTheDay?: (race: Driven, me: ResultRow, rival: string) => boolean;
  /** Whether it can no longer be done, for what cannot be made up for on the road. */
  readonly gone?: (race: Driven) => boolean;
  good(race: Driven, me: ResultRow, rival: string): boolean;
}

/** Mains a deal runs for. */
export const RACES = 5;
/** Anybody can beat a single rival now and then: a deal is about racing. */
export const SMALLEST = 4;
/** Every deal met makes the next one with the same firm harder and better paid. */
export const LEVELS: readonly { readonly name: string; readonly field: Difficulty; readonly pay: number }[] = [
  { name: 'First deal', field: 'easy', pay: 1 },
  { name: 'Second deal', field: 'medium', pay: 1.6 },
  { name: 'Works deal', field: 'hard', pay: 2.4 },
];

const LOOSE = 0.3;
const anywhere = (): null => null;
/** Has a place that stands: over the line, or out of a knockout. */
const placed = (me: ResultRow): boolean => me.time !== null || me.out !== undefined;
const podium = (_: Driven, me: ResultRow): boolean => placed(me) && me.place <= 3;

export const FIRMS: readonly Firm[] = [
  {
    id: 'kilowatt',
    pitch: 'Motors wound by hand by a family of eleven.',
    scope: 'mains with electric power',
    task: () => 'Finish in the first three',
    brief: () => 'Top three',
    paid: 'on the podium',
    need: 3,
    pay: 90,
    bonus: 300,
    rank: 6,
    outside: ({ power }) => (power === 'electric' ? null : 'it wants electric power'),
    good: podium,
  },
  {
    id: 'parrot',
    pitch: 'Loud little engines, and proud of it.',
    scope: 'mains with nitro power',
    task: () => 'Finish in the first three',
    brief: () => 'Top three',
    paid: 'on the podium',
    need: 3,
    pay: 90,
    bonus: 300,
    rank: 6,
    outside: ({ power }) => (power === 'nitro' ? null : 'it wants nitro power'),
    good: podium,
  },
  {
    id: 'mudlark',
    pitch: 'Tyres that would rather be dirty.',
    scope: 'mains on clay, dirt, grass, sand or gravel',
    task: () => 'Take the flag without calling a marshal',
    brief: () => 'No marshal',
    gone: ({ marshals }) => marshals > 0,
    paid: 'no marshal needed',
    need: 3,
    pay: 80,
    bonus: 250,
    rank: 6,
    outside: ({ trackId }) => (surfaceAt(surfaceIndex(trackById(trackId).surface)).loose >= LOOSE ? null : 'it wants loose ground'),
    good: ({ marshals }, me) => me.time !== null && marshals === 0,
  },
  {
    id: 'slidewell',
    pitch: 'Shock absorbers for people who count in thousandths.',
    scope: 'all mains',
    task: () => 'Drive the fastest lap of the race',
    brief: () => 'Fastest lap',
    paid: 'fastest lap',
    need: 2,
    pay: 120,
    bonus: 350,
    rank: 5,
    outside: anywhere,
    good: ({ results }, me) => me.bestLap !== null && results.every((r) => r.isPlayer || r.bestLap === null || (me.bestLap ?? Infinity) <= r.bestLap),
  },
  {
    id: 'orchard',
    pitch: 'Fresh battery packs, picked every morning.',
    scope: 'mains you start from fourth or further back',
    task: () => 'Gain three places from the grid',
    brief: () => 'Three places up',
    paid: 'three places gained',
    need: 2,
    pay: 130,
    bonus: 350,
    rank: 4,
    outside: anywhere,
    onTheDay: ({ grid }) => grid >= 4,
    good: ({ grid }, me) => placed(me) && me.place <= grid - 3,
  },
  {
    id: 'owl',
    pitch: 'Cells for people who race after supper.',
    scope: 'mains outdoors at dusk or at night',
    task: () => 'Finish first or second',
    brief: () => 'Top two',
    paid: 'in the first two after dark',
    need: 3,
    pay: 120,
    bonus: 380,
    rank: 4,
    outside: ({ trackId, time }) => (indoors(trackById(trackId).venue) ? 'it wants a track outdoors' : time === 'dusk' || time === 'night' ? null : 'it wants dusk or night'),
    good: (_, me) => placed(me) && me.place <= 2,
  },
  {
    id: 'hobbies',
    pitch: 'The shop on the corner. The son picks the drivers.',
    scope: 'mains with the driver it names in them',
    task: (rival) => `Finish ahead of ${rival}`,
    brief: (rival) => `Beat ${rival.slice(rival.lastIndexOf(' ') + 1)}`,
    paid: 'ahead of the rival',
    need: 3,
    pay: 120,
    bonus: 380,
    rank: 3,
    outside: anywhere,
    onTheDay: ({ results }, _, rival) => results.some((r) => r.name === rival),
    good: ({ results }, me, rival) => results.some((r) => r.name === rival && r.place > me.place),
  },
];

export const firmOf = (id: BrandId): Firm => {
  const firm = FIRMS.find((f) => f.id === id);
  if (!firm) throw new Error(`no such firm: ${id}`);
  return firm;
};
