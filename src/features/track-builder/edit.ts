/** Changes to a drawing. Each gives a new design and leaves the old one alone, so that they can be undone. */
import { clamp, wrap } from '@/shared';
import type { DesignPoint, ObstacleKind, TrackDesign } from '@/features/tracks';
import { DESIGN_LIMITS, roomFor } from '@/features/tracks';

/** The sheet the layout is drawn on, metres. The stand stands in front of it. */
export const SHEET = { x: [-25, 25], z: [-10, 30] } as const;

const tidy = (n: number, [low, high]: readonly [number, number]): number => clamp(Math.round(n * 20) / 20, low, high);
const place = (p: DesignPoint): DesignPoint => ({ x: tidy(p.x, SHEET.x), z: tidy(p.z, SHEET.z) });

export const movePoint = (d: TrackDesign, i: number, to: DesignPoint): TrackDesign => ({ ...d, points: d.points.map((p, n) => (n === i ? place(to) : p)) });

/** Other points, with everything that lies along them put where it now is. */
const along = (d: TrackDesign, points: readonly DesignPoint[], moved: (at: number) => number): TrackDesign => ({
  ...d,
  points,
  obstacles: d.obstacles.map((o) => ({ ...o, at: moved(o.at) })),
  ...(d.start === undefined ? {} : { start: moved(d.start) }),
});

/** A new point on the track at `at`, such as halfway between two others at 3.5. Null when there are enough. The new point is number floor(at) + 1. */
export const insertPoint = (d: TrackDesign, at: number, p: DesignPoint): TrackDesign | null => {
  if (d.points.length >= DESIGN_LIMITS.points[1]) return null;
  const before = Math.floor(at);
  const part = clamp(at - before, 0.02, 0.98);
  // Obstacles and the start count in points: they stay where they are on the ground.
  return along(d, [...d.points.slice(0, before + 1), place(p), ...d.points.slice(before + 1)], (now) => {
    const since = now - before;
    if (since < 0) return now;
    return since >= 1 ? now + 1 : before + (since < part ? since / part : 1 + (since - part) / (1 - part));
  });
};

/** Null when there are too few left to make a track. */
export const removePoint = (d: TrackDesign, i: number): TrackDesign | null => {
  const n = d.points.length;
  if (n <= DESIGN_LIMITS.points[0]) return null;
  return along(d, d.points.filter((_, k) => k !== i), (now) => {
    const since = wrap(now - (i - 1), n);
    // The two stretches on either side of the point become one.
    return wrap(since < 2 ? i - 1 + since / 2 : now > i ? now - 1 : now, n - 1);
  });
};

/** Puts an obstacle where it fits best, or where there is no room at the beginning, to be moved by hand. Null when there are enough. */
export const addObstacle = (d: TrackDesign, kind: ObstacleKind): TrackDesign | null =>
  d.obstacles.length >= DESIGN_LIMITS.obstacles ? null : { ...d, obstacles: [...d.obstacles, { kind, at: roomFor(d, kind) ?? 0 }] };

export const moveObstacle = (d: TrackDesign, i: number, at: number): TrackDesign => ({
  ...d,
  obstacles: d.obstacles.map((o, n) => (n === i ? { ...o, at: wrap(Math.round(at * 100) / 100, d.points.length) } : o)),
});

export const removeObstacle = (d: TrackDesign, i: number): TrackDesign => ({ ...d, obstacles: d.obstacles.filter((_, n) => n !== i) });

export const moveStart = (d: TrackDesign, at: number): TrackDesign => ({ ...d, start: wrap(Math.round(at * 100) / 100, d.points.length) });
