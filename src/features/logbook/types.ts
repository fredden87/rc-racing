import { defineService } from '@/shared';

/** What a car has done with the player at the wheel. */
export interface CarLog {
  /** Full laps on a track, in races, practice, time trials and rallies. */
  readonly laps: number;
  readonly metres: number;
  /** Mains with others in them, and how those went. */
  readonly mains: number;
  readonly wins: number;
  readonly podiums: number;
  /** Marshal calls in those mains. */
  readonly marshals: number;
}

export interface LogBook {
  of(carId: string): CarLog;
  /** All cars together. */
  readonly total: CarLog;
}
export const LogBookService = defineService<LogBook>('logbook');
