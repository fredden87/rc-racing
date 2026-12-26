import type { SessionConfig } from '@/features/race';
import type { TimeOfDay, TrackDef } from '@/features/tracks';
import { BOULDERS } from '@/features/tracks';
import type { CarLook } from '@/features/cars';
import { CRAWLER, defaultSetup } from '@/features/cars';

/** Time for one go, s. */
export const CRAWL_SECONDS = 300;

/** One go on a course: fewest points first, and between equals the quicker one. */
export interface Score {
  readonly points: number;
  /** Null for a go that the clock ended. */
  readonly time: number | null;
}
export interface Line extends Score {
  readonly name: string;
}

/** What the club's best have on their cards, course by course. */
const CARDS: Readonly<Record<string, readonly Line[]>> = {
  goatpath: [
    { name: 'Ines Calder', points: 0, time: 96 },
    { name: 'Bo Lindqvist', points: 2, time: 104 },
    { name: 'Hana Sorel', points: 6, time: 121 },
    { name: 'Gus Okoro', points: 13, time: 138 },
    { name: 'Rosa Trevino', points: 24, time: 163 },
  ],
  stairwell: [
    { name: 'Ines Calder', points: 1, time: 118 },
    { name: 'Teo Marsh', points: 5, time: 127 },
    { name: 'Nadia Quill', points: 13, time: 149 },
    { name: 'Felix Brandt', points: 21, time: 171 },
    { name: 'Mika Aalto', points: 36, time: 214 },
  ],
  molars: [
    { name: 'Ines Calder', points: 3, time: 152 },
    { name: 'Priya Dass', points: 12, time: 178 },
    { name: 'Sam Achterberg', points: 23, time: 201 },
    { name: 'Lena Voss', points: 35, time: 236 },
    { name: 'Owen Pike', points: 58, time: null },
  ],
};
export const cardOf = (courseId: string): readonly Line[] => CARDS[courseId] ?? [];

export const better = (a: Score, b: Score): boolean => a.points < b.points || (a.points === b.points && (a.time ?? Infinity) < (b.time ?? Infinity));

/** 1 for the best of the club. */
export const placeOf = (courseId: string, score: Score): number => 1 + cardOf(courseId).filter((l) => !better(score, l)).length;

/** Credits for standing third, second or first on a course. Paid once: whoever moves up gets the difference. */
const PURSE: Readonly<Record<string, readonly [number, number, number]>> = { goatpath: [120, 80, 50], stairwell: [200, 140, 80], molars: [320, 220, 130] };
export const purseFor = (courseId: string, place: number): number => PURSE[courseId]?.[place - 1] ?? 0;

export const courseById = (id: string): TrackDef => {
  const found = BOULDERS.find((d) => d.id === id) ?? BOULDERS[0];
  if (!found) throw new Error('there are no boulders');
  return found;
};

/** A go for the player in the club's crawler, with their own number on it. */
export const crawlRun = (course: TrackDef, time: TimeOfDay, number: number, seed: number): SessionConfig => {
  const look: CarLook = { livery: CRAWLER.liveries[0]?.id ?? '', custom: null, number };
  return {
    mode: 'crawl',
    title: 'Rock crawl',
    trackId: course.id,
    time,
    limit: { kind: 'time', seconds: CRAWL_SECONDS },
    start: 'grid',
    difficulty: 'easy',
    seed,
    assists: { steering: 0, stability: 0 },
    entries: [{ name: 'You', driver: 'player', carId: CRAWLER.id, power: 'electric', setup: defaultSetup(CRAWLER), look, skill: 0 }],
  };
};
