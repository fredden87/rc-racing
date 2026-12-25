import { wrap } from '@/shared';
import type { ShotKind } from '@/features/replay';
import type { Track } from '@/features/tracks';

/** What the director of the race behind the menu sees of a car. */
export interface OnAir {
  readonly index: number;
  /** Distance along the lap, and metres raced in all. */
  readonly s: number;
  readonly progress: number;
  readonly speed: number;
}

export interface LiveShot {
  readonly kind: ShotKind;
  readonly car: number;
  /** Seconds it is held, unless the car leaves the camera behind sooner. */
  readonly hold: number;
  /** Metres ahead of the car where the camera is set up. */
  readonly ahead: number;
}

const HOLD: Readonly<Record<ShotKind, number>> = { orbit: 5, trackside: 4, post: 5, flyby: 3.6, stand: 5, onboard: 5 };
/** Seconds of driving before a car reaches the camera. */
const APPROACH = 1.3;
/** Metres to a jump at which a car is still worth waiting for: beyond, it is a speck behind the edging. */
const FAR = 7.5;
/** Wide and close shots take turns, and one is from the roof of the car behind. Not the stand: race control and the gantry are in the way of it too often. */
const ORDER: readonly ShotKind[] = ['post', 'trackside', 'onboard', 'trackside', 'orbit'];

/** The next shot of a live race: a car on the grid, then jumps as they come and the closest fight in between. */
export const nextShot = (n: number, previous: ShotKind | null, cars: readonly OnAir[], track: Track): LiveShot => {
  const running = cars.some((c) => c.speed > 1.5);
  const first = cars[0]?.index ?? 0;
  if (!running) return { kind: 'orbit', car: first, hold: HOLD.orbit, ahead: 0 };

  if (previous !== 'flyby')
    for (const c of cars)
      for (const j of track.jumps) {
        const metres = wrap(j.takeoff - c.s, track.center.length);
        const seconds = metres / Math.max(1, c.speed);
        if (c.speed > 2.5 && seconds > 0.6 && metres < FAR) return { kind: 'flyby', car: c.index, hold: HOLD.flyby, ahead: metres };
      }

  // The car behind in the closest pair: both are in the picture, and something may happen.
  const order = [...cars].sort((a, b) => b.progress - a.progress);
  let chaser = order[0];
  let closest = Infinity;
  order.forEach((c, i) => {
    const gap = i === 0 ? Infinity : (order[i - 1] as OnAir).progress - c.progress;
    if (c.speed > 1.5 && gap < closest) {
      closest = gap;
      chaser = c;
    }
  });
  let kind = ORDER[n % ORDER.length] as ShotKind;
  if (kind === previous) kind = ORDER[(n + 1) % ORDER.length] as ShotKind;
  return { kind, car: chaser?.index ?? first, hold: HOLD[kind], ahead: (chaser?.speed ?? 0) * APPROACH };
};

/** Seconds after the flag that belong to the player's own car, and after a knockout, before a marshal carries it off. */
const OWN = { home: 4, out: 2.2 };

/** The cars to show once the player is home: their own on its way through the line, then whoever still races, and all of them when nobody does. */
export const afterFlag = (since: number, player: number, cars: readonly OnAir[], finished: (index: number) => boolean, out = false): OnAir[] => {
  if (since < (out ? OWN.out : OWN.home)) return cars.filter((c) => c.index === player);
  const racing = cars.filter((c) => !finished(c.index));
  return racing.length > 0 ? racing : [...cars];
};
