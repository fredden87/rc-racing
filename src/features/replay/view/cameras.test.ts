import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { LinePoint } from '@/features/tracks';
import { buildTrack, TRACKS } from '@/features/tracks';
import { quat, vec3 } from '@/shared';
import { createReplayCamera } from './cameras';

const point: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };

describe("drivers' stand camera", () => {
  it.each(TRACKS.map((t) => [t.id, t] as const))('opens wide, then holds a car at speed large in the picture on %s', (_, def) => {
    const track = buildTrack(def);
    const lens = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 400);
    const shot = createReplayCamera(track, lens);
    const dt = 1 / 60;
    const speed = 8;
    const seen = new THREE.Vector3();
    /** Length of a 0.4 m car against the height of the picture. */
    const size = (): number => 0.2 / lens.position.distanceTo(seen.set(point.x, point.y, point.z)) / Math.tan((lens.fov * Math.PI) / 360);
    for (let from = 0; from < track.center.length; from += 20) {
      track.center.at(from, point);
      shot.cut('stand', { position: vec3(point.x, point.y, point.z), rotation: quat() } as Parameters<typeof shot.cut>[1], 0);
      let first = 0;
      for (let t = 0; t < 4; t += dt) {
        track.center.at((from + t * speed) % track.center.length, point);
        shot.frame(dt, point, { x: point.tx * speed, y: 0, z: point.tz * speed }, t);
        first ||= size();
        lens.updateMatrixWorld();
        seen.set(point.x, point.y, point.z).project(lens);
        expect(Math.max(Math.abs(seen.x), Math.abs(seen.y))).toBeLessThan(0.8);
      }
      expect(first).toBeLessThan(0.15);
      expect(size()).toBeGreaterThan(0.25);
    }
  });
});
