import type { GridSlot, LinePoint, Track } from './types';

/** How far past the start line the start tree stands, m: near enough to fill the picture, far enough to be looked at. */
const TREE = 1.7;

/** Where the start tree of a drag strip stands, on the paint between the lanes. `yaw` is the way the cars go. */
export const treeSpot = ({ center, startS }: Pick<Track, 'center' | 'startS'>): GridSlot => {
  const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  center.at(startS + TREE, p);
  return { x: p.x, z: p.z, yaw: Math.atan2(p.tx, p.tz) };
};
