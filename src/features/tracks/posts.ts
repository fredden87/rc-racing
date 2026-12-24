import type { LinePoint, Track } from './types';

/** Where the number board of a marshal post stands: a step behind the marshal and beside them. */
export const postBoard = (track: Pick<Track, 'center'>, post: Track['marshals'][number]): Track['marshals'][number] => {
  const at: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  track.center.at(post.s, at);
  const dx = at.x - post.x;
  const dz = at.z - post.z;
  const l = Math.hypot(dx, dz) || 1;
  return { x: post.x - (dx / l) * 0.3 + at.tx * 0.4, z: post.z - (dz / l) * 0.3 + at.tz * 0.4, s: post.s };
};
