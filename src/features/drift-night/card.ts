import type { CarLook } from '@/features/cars';
import { defaultSetup, DRIFTER } from '@/features/cars';
import type { SessionConfig } from '@/features/race';
import type { TimeOfDay } from '@/features/tracks';
import { DRIFT_COURSE } from '@/features/tracks';

/** Laps in a run. The best one counts. */
export const DRIFT_LAPS = 3;

export interface Line {
  readonly name: string;
  readonly points: number;
}

/** The best laps of the club, out of 100. */
export const DRIFT_CARD: readonly Line[] = [
  { name: 'Hana Sorel', points: 95 },
  { name: 'Teo Marsh', points: 89 },
  { name: 'Ines Calder', points: 81 },
  { name: 'Felix Brandt', points: 68 },
  { name: 'Gus Okoro', points: 47 },
];

/** 1 for the best of the club. Whoever only equals somebody stands behind them. */
export const placeOf = (points: number): number => 1 + DRIFT_CARD.filter((l) => l.points >= points).length;

/** Credits for standing first, second or third. Paid once: whoever moves up gets the difference. */
const PURSE = [320, 220, 130] as const;
export const purseFor = (place: number): number => PURSE[place - 1] ?? 0;

/** A run for the player in the club's drift car, with their own number on it. */
export const driftRun = (time: TimeOfDay, number: number, seed: number): SessionConfig => {
  const look: CarLook = { livery: DRIFTER.liveries[0]?.id ?? '', custom: null, number, lights: true };
  return {
    mode: 'drift',
    title: 'Drift night',
    trackId: DRIFT_COURSE.id,
    time,
    limit: { kind: 'laps', laps: DRIFT_LAPS },
    start: 'grid',
    difficulty: 'easy',
    seed,
    assists: { steering: 0, stability: 0 },
    entries: [{ name: 'You', driver: 'player', carId: DRIFTER.id, power: 'electric', setup: defaultSetup(DRIFTER), look, skill: 0 }],
  };
};
