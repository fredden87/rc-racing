import { wrap } from '@/shared';
import type { CenterLine, LinePoint, PitLane } from './types';

/** Distance from the track edge to the edging. */
export const EDGE_GAP = 0.1;
/** Width of the pit lane beside the edging. */
export const PIT_WIDTH = 1.7;

/** Metres of free ground between a point and the edging or pit lane. Negative on the track. */
export type Clearance = (x: number, z: number) => number;

export const createClearance = (center: CenterLine, pit: PitLane): Clearance => {
  const near: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  const probe = { s: 0, offset: 0, distance: 0 };
  const lane: { x: number; z: number }[] = [];
  const run = wrap(pit.exit - pit.entry, center.length);
  for (let d = 0; d <= run; d += 0.4) {
    const s = wrap(pit.entry + d, center.length);
    const middle = pit.laneOffset(s);
    if (Math.abs(middle) < 0.1) continue;
    center.at(s, near);
    lane.push({ x: near.x + near.tz * middle, z: near.z - near.tx * middle });
  }
  return (x, z) => {
    center.project(x, z, probe);
    center.at(probe.s, near);
    let free = probe.distance - near.half - EDGE_GAP;
    for (const p of lane) free = Math.min(free, Math.hypot(x - p.x, z - p.z) - PIT_WIDTH / 2 - 0.05);
    return free;
  };
};
