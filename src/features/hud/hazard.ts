import { wrap } from '@/shared';

/** What the timing screen has to know of a car to call it a hazard. */
export interface Obstacle {
  readonly s: number;
  readonly speed: number;
  /** In the marshal's hands: off the track for now, but set down there in a moment. */
  readonly resetting: number;
  readonly finished: boolean;
  readonly inLane: boolean;
}

/** Slower than walking pace on the track is as good as parked, m/s. */
const PARKED = 1;
/** Seconds of warning, and the shortest and longest reach it comes to, m. */
const NOTICE = 2.2;
const NEAR = 6;
const FAR = 18;

/** Metres to the next car that stands still in the way of one at `s`, null when the road is clear. */
export const hazardAhead = (s: number, speed: number, length: number, others: Iterable<Obstacle>): number | null => {
  if (speed < PARKED) return null;
  const reach = Math.min(FAR, Math.max(NEAR, speed * NOTICE));
  let next: number | null = null;
  for (const o of others) {
    if (o.finished || o.inLane || (o.speed > PARKED && o.resetting <= 0)) continue;
    const gap = wrap(o.s - s, length);
    if (gap > 0.6 && gap < reach && (next === null || gap < next)) next = gap;
  }
  return next;
};
