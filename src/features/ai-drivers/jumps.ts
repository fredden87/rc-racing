import type { JumpInfo, LinePoint, Track } from '@/features/tracks';

const GRAVITY = 9.81;

/** The take-off speeds a driver aims for at one jump. */
export interface JumpPlan {
  /** Distance of the lip along the centre line. */
  readonly lip: number;
  /** Length of the ramp up to it. */
  readonly run: number;
  /** Metres after the lip in which the car is likely in the air and cannot brake. */
  readonly flight: number;
  /** Fastest speed that still comes down on or just past the landing slope. */
  readonly max: number;
  /** Speed needed to clear the gap of a double, 0 when the jump can be rolled at any speed. */
  readonly min: number;
  /** Worth lining up for: a double, or a real flight over a track that does not bend away below it. */
  readonly square: boolean;
}

/** Metres a track may move aside over the first six after a lip and still count as straight. */
const STRAIGHT = 0.6;

/**
 * Speed that brings a car leaving the lip at `rise` (dy/dx) down again `reach` metres further on,
 * `drop` metres below the lip.
 */
export const flightSpeed = (reach: number, rise: number, drop: number): number => {
  const fall = reach * rise + drop;
  return fall <= 0.001 ? Infinity : Math.sqrt((GRAVITY * reach * reach * (1 + rise * rise)) / (2 * fall));
};

/** Reads each take-off and landing from the built profile of the track. */
export const planJumps = (track: Track, overshoot: number): JumpPlan[] => {
  const { center } = track;
  const length = center.length;
  const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  const height = (s: number): number => center.at(s, p).y;
  const ahead = (from: number, to: number): number => ((to - from) % length + length) % length;

  const plan = (jump: JumpInfo): JumpPlan => {
    const lip = jump.takeoff;
    const top = Math.max(height(lip - 0.1), height(lip));
    const rise = Math.min(0.6, Math.max(0, (height(lip - 0.05) - height(lip - 0.35)) / 0.3));
    let run = 0.6;
    while (run < 2.6 && height(lip - run - 0.1) < height(lip - run) - 0.006) run += 0.1;

    const gap = ahead(lip, jump.landing);
    let dip = top;
    for (let d = 0.1; d < gap; d += 0.1) dip = Math.min(dip, height(lip + d));
    const isDouble = gap > 0.6 && gap < 4 && top - dip > jump.height * 0.55 && height(jump.landing) - dip > jump.height * 0.4;

    // Where the landing slope runs out.
    let end = gap;
    while (end < gap + 3.5 && height(lip + end + 0.1) < height(lip + end) - 0.004) end += 0.1;
    const reach = end + overshoot + (jump.height < 0.18 ? 2 : 0);
    const max = flightSpeed(reach, rise, top - height(lip + reach));
    const clear = gap + 0.25;
    const min = isDouble ? flightSpeed(clear, rise, top - height(lip + clear)) * 1.04 : 0;
    center.at(lip, p);
    const { x, z, tx, tz } = p;
    center.at(lip + 6, p);
    const aside = Math.abs((p.x - x) * tz - (p.z - z) * tx);
    const square = min > 0 || (jump.height >= 0.18 && aside < STRAIGHT);
    return { square, lip, run, flight: jump.height < 0.18 ? Math.min(end, 0.8) : end, max: Math.max(max, min * 1.12, 3.5), min: Number.isFinite(min) ? min : 0 };
  };
  return track.jumps.map(plan);
};
