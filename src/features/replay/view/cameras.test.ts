import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { LinePoint } from '@/features/tracks';
import { buildTrack, JUMP_YARD, TRACKS } from '@/features/tracks';
import { quat, vec3 } from '@/shared';
import { inSight } from '../sight';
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

describe('a long flight in the jump yard', () => {
  const track = buildTrack(JUMP_YARD);
  const scene = { ground: track.ground, barriers: track.barriers, marshals: [...track.marshals] };
  const on = (s: number, up = 0) => {
    track.center.at(s % track.center.length, point);
    return { position: vec3(point.x, point.y + up, point.z) };
  };
  it.each([
    ['flyby', 0],
    ['flyby', 1],
    ['stand', 0],
    ['stand', 1],
  ] as const)('is held by the camera (%s) from the run-up to beyond the landing of ramp %i', (kind, ramp) => {
    const lens = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 400);
    const shot = createReplayCamera(track, lens);
    const jump = track.jumps[ramp];
    if (!jump) throw new Error('no ramp');
    const land = jump.takeoff + 14;
    shot.cut(kind, on(land), 0, on(jump.takeoff));
    if (kind === 'flyby') expect(shot.label).toBe('Jump camera');
    const dt = 1 / 60;
    const seen = new THREE.Vector3();
    let hidden = 0;
    let before = 0;
    for (let s = jump.takeoff - 8, t = 0; s < land + 4; s += 10 * dt, t += dt) {
      const flown = (s - jump.takeoff) / 14;
      const { position } = on(s, flown > 0 && flown < 1 ? 9.6 * flown * (1 - flown) : 0);
      shot.frame(dt, position, { x: point.tx * 10, y: t > 0 ? (position.y - before) / dt : 0, z: point.tz * 10 }, t);
      before = position.y;
      expect(shot.lost()).toBe(false);
      lens.updateMatrixWorld();
      seen.set(position.x, position.y, position.z).project(lens);
      expect(Math.max(Math.abs(seen.x), Math.abs(seen.y))).toBeLessThan(0.95);
      if (!inSight(scene, lens.position, { x: position.x, y: position.y + 0.06, z: position.z })) hidden += dt;
    }
    // Only the ramp itself hides it, for as long as it climbs.
    if (kind === 'flyby') expect(hidden).toBeLessThan(0.5);
  });
});

describe('free camera', () => {
  const def = TRACKS[0];
  if (!def) throw new Error('no track');
  const track = buildTrack(def);
  const setUp = () => {
    const lens = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 400);
    const shot = createReplayCamera(track, lens);
    track.center.at(10, point);
    const car = { position: vec3(point.x, point.y, point.z), rotation: quat() } as Parameters<typeof shot.cut>[1];
    const show = (): number => {
      shot.frame(0, car.position, vec3(), 0);
      return lens.position.distanceTo(car.position);
    };
    return { lens, shot, car, show };
  };

  it('takes over on the side of the car the last camera was on, within arm’s reach', () => {
    const { lens, shot, car, show } = setUp();
    shot.cut('stand', car, 0);
    show();
    const from = lens.position.clone().sub(car.position).setY(0).normalize();
    shot.cut('free', car, 0);
    expect(show()).toBeLessThan(2.4);
    expect(lens.position.clone().sub(car.position).setY(0).normalize().dot(from)).toBeGreaterThan(0.99);
  });

  it('stays out of the ground and the car however far it is turned, and where it was after a jump in time', () => {
    const { lens, shot, car, show } = setUp();
    shot.cut('free', car, 0);
    for (const [tilt, zoom] of [[-9, 0.001], [9, 0.001], [-9, 1000], [9, 1000]] as const) {
      shot.look(1, tilt, zoom);
      const away = show();
      expect(away).toBeGreaterThan(0.4);
      expect(away).toBeLessThan(7.5);
      expect(lens.position.y).toBeGreaterThan(track.ground.heightAt(lens.position.x, lens.position.z) + 0.05);
    }
    const before = lens.position.clone();
    shot.cut('free', car, 0);
    show();
    expect(lens.position.distanceTo(before)).toBeLessThan(1e-6);
  });
});
