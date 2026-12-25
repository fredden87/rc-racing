import { describe, expect, it } from 'vitest';
import type { Vec3 } from '@/shared';
import { buildTrack, trackById, TRACKS } from '@/features/tracks';
import { stayInside, tallWalls } from './walls';

describe('the chase camera at a fence', () => {
  const track = buildTrack(trackById('backyard'));
  const walls = tallWalls(track.barriers.all, track.ground);
  const right = Math.max(...walls.flatMap((w) => [w.ax, w.bx]));
  const top = Math.max(...walls.flatMap((w) => [w.az, w.bz]));

  it('knows the four sides of every ground and none of the boards along the track', () => {
    for (const def of TRACKS) {
      const built = buildTrack(def);
      expect(tallWalls(built.barriers.all, built.ground)).toHaveLength(4);
    }
  });

  it('stays on the side of the car and looks down on it from higher up', () => {
    const car = { x: right - 0.3, y: 0, z: 0 };
    const eye = { x: right + 0.7, y: 0.5, z: 0 };
    expect(stayInside(walls, car, eye)).toBeGreaterThan(0.6);
    expect(eye.x).toBeCloseTo(right - 0.12);
    expect(eye.y).toBeGreaterThan(1);
  });

  it('holds in a corner, where two fences meet', () => {
    const eye = { x: right + 0.4, y: 0.5, z: top + 0.4 };
    stayInside(walls, { x: right - 0.3, y: 0, z: top - 0.3 }, eye);
    expect(eye.x).toBeLessThan(right);
    expect(eye.z).toBeLessThan(top);
  });

  it('leaves the camera alone everywhere else', () => {
    const eye: Vec3 = { x: right - 2, y: 0.5, z: 0 };
    expect(stayInside(walls, { x: right - 3, y: 0, z: 0 }, eye)).toBe(0);
    expect(eye).toEqual({ x: right - 2, y: 0.5, z: 0 });
  });
});
