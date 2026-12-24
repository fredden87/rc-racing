import type { LinePoint, Track } from '@/features/tracks';
import type { Vec3 } from '@/shared';
import { clamp, wrap, wrapAngle } from '@/shared';

/** Share of the way towards the bend the eyes turn, and the most they do, in radians. */
const SHARE = 0.75;
const MOST = 0.42;

/** The narrowest view across, and the tallest view up and down that does not bend the picture, in degrees. */
const ACROSS = 52;
const TALLEST = 80;

/** The lens for a picture this wide: a phone held upright needs a taller view to see any of the bend. */
export const lensFor = (fov: number, aspect: number): number => {
  const across = Math.tan((ACROSS * Math.PI) / 360) / aspect;
  const needed = (Math.atan(across) * 360) / Math.PI;
  return Math.max(fov, Math.min(TALLEST, needed));
};

const point: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };

/**
 * How far to turn the view from `heading` to look where the track goes, as a driver does: positive to the left.
 * `s` is where the car is on the lap. Nothing for a car that points the other way.
 */
export const gazeInto = (track: Pick<Track, 'center'>, position: Readonly<Vec3>, s: number, speed: number, heading: number): number => {
  track.center.at(wrap(s + 2 + speed * 0.55, track.center.length), point);
  const bearing = wrapAngle(Math.atan2(point.x - position.x, point.z - position.z) - heading);
  if (Math.abs(bearing) > 1.9) return 0;
  return clamp(bearing * SHARE, -MOST, MOST);
};
