import { clamp } from '@/shared';
import type { LinePoint, Track } from './types';

type Seen = Pick<Track, 'center' | 'def' | 'ground'>;

/** Height of a driver's eyes above the floor of the stand, m. */
const EYES = 1.15;

/** Where a driver looks from: the eyes of whoever stands in the middle of the drivers' stand. */
export const standEyes = ({ def, ground }: Pick<Track, 'def' | 'ground'>): { x: number; y: number; z: number } => {
  const { x, z, height } = def.stand;
  return { x, y: ground.heightAt(x, z) + height + EYES, z };
};

/** Tells how many metres of track something hides from the drivers' stand, by its place, its half width and its height. */
export type Hides = (x: number, z: number, half: number, tall: number) => number;

/** Metres of track that something may hide from the drivers before it had better stand elsewhere. */
export const IN_SIGHT = 0.35;

/** Metres between the places on the track that are looked at. */
const STEP = 0.35;

export const createSight = (track: Seen): Hides => {
  const eye = standEyes(track);
  const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  const n = Math.ceil(track.center.length / STEP);
  // A car in the middle of the road and one on either side of it, as high as its body.
  const cars = Array.from({ length: n }, (_, i) => {
    track.center.at((i * track.center.length) / n, p);
    return [-0.6, 0, 0.6].map((side) => {
      const x = p.x + p.tz * p.half * side;
      const z = p.z - p.tx * p.half * side;
      return { x: x - eye.x, y: track.ground.heightAt(x, z) + 0.1 - eye.y, z: z - eye.z };
    });
  });
  return (x, z, half, tall) => {
    const dx = x - eye.x;
    const dz = z - eye.z;
    const top = track.ground.heightAt(x, z) + tall - eye.y;
    let hidden = 0;
    for (const row of cars)
      for (const car of row) {
        // The point of the line of sight that passes closest.
        const t = clamp((dx * car.x + dz * car.z) / (car.x * car.x + car.z * car.z), 0, 1);
        if (Math.hypot(car.x * t - dx, car.z * t - dz) < half && car.y * t < top) hidden++;
      }
    return (hidden / 3 / n) * track.center.length;
  };
};
