import * as THREE from 'three';
import type { LinePoint, Projection, Track } from '@/features/tracks';
import type { Vec3 } from '@/shared';
import { clamp, damp, wrap } from '@/shared';
import type { CarSample } from '../recorder';
import type { ShotKind } from '../shots';

/** Half the height of the picture at the car, and the lens limits in degrees, per kind of shot. */
const LENS: Readonly<Record<ShotKind, { half: number; min: number; max: number; follow: number; lead: number }>> = {
  stand: { half: 1.1, min: 6, max: 34, follow: 9, lead: 0.1 },
  trackside: { half: 0.42, min: 14, max: 52, follow: 16, lead: 0.03 },
  post: { half: 0.7, min: 11, max: 46, follow: 11, lead: 0.08 },
  flyby: { half: 0.62, min: 22, max: 58, follow: 18, lead: 0.02 },
  orbit: { half: 0.36, min: 30, max: 48, follow: 30, lead: 0 },
};
/** Beyond this a car is a speck even through the lens, and the camera moves on. */
const REACH: Readonly<Record<ShotKind, number>> = { stand: Infinity, trackside: 8, post: 13, flyby: 9, orbit: Infinity };
const ORBIT_RADIUS = 0.95;

export interface ReplayCamera {
  readonly label: string;
  /** Takes up a new position, chosen from where the car will be. */
  cut(kind: ShotKind, anchor: CarSample, side: number): void;
  /** Aims at the car. `elapsed` is the time since the shot began. */
  frame(dt: number, position: Readonly<Vec3>, velocity: Readonly<Vec3>, elapsed: number): void;
  /** True when the car is leaving a fixed camera far behind. */
  lost(): boolean;
}

export const createReplayCamera = (track: Track, camera: THREE.PerspectiveCamera): ReplayCamera => {
  const eye = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const want = new THREE.Vector3();
  const drift = new THREE.Vector3();
  const point: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  const projection: Projection = { s: 0, offset: 0, distance: 0 };
  const length = track.center.length;
  let kind: ShotKind = 'stand';
  let label = '';
  let fresh = true;
  let turn = 0;
  let away = 0;
  let leaving = false;

  const ground = (x: number, z: number): number => track.ground.heightAt(x, z);

  /** A spot just outside the edging at distance `s`; `out` picks the side, +1 left of travel. */
  const beside = (s: number, out: number, clear: number, height: number): void => {
    const at = wrap(s, length);
    track.center.at(at, point);
    // Never in the pit lane: that side belongs to the crews.
    const side = out === track.pit.side && track.pit.laneOffset(at) !== 0 ? -out : out;
    const off = side * (point.half + clear);
    const x = point.x + point.tz * off;
    const z = point.z - point.tx * off;
    eye.set(x, ground(x, z) + height, z);
  };

  return {
    get label() {
      return label;
    },
    cut: (next, anchor, side) => {
      kind = next;
      fresh = true;
      drift.set(0, 0, 0);
      const p = anchor.position;
      track.center.project(p.x, p.z, projection);
      track.center.at(projection.s, point);
      // Outside of the corner: positive curvature turns left, so the outside is on the right.
      const out = Math.abs(point.curvature) > 0.08 ? -Math.sign(point.curvature) : side % 2 === 0 ? 1 : -1;
      if (kind === 'stand') {
        const stand = track.def.stand;
        eye.set(stand.x, ground(stand.x, stand.z) + stand.height + 1.15, stand.z);
        label = "Drivers' stand";
      } else if (kind === 'post') {
        let best = 0;
        let near = Infinity;
        track.marshals.forEach((m, i) => {
          const d = Math.hypot(m.x - p.x, m.z - p.z);
          if (d < near) {
            near = d;
            best = i;
          }
        });
        const post = track.marshals[best] ?? { x: p.x, z: p.z, s: projection.s };
        track.center.at(post.s, point);
        const dx = point.x - post.x;
        const dz = point.z - post.z;
        const l = Math.hypot(dx, dz) || 1;
        // A step in front of the marshal, towards the track.
        const x = post.x + (dx / l) * 0.35;
        const z = post.z + (dz / l) * 0.35;
        eye.set(x, ground(x, z) + 0.8, z);
        label = `Marshal post ${best + 1}`;
      } else if (kind === 'flyby') {
        let jump: (typeof track.jumps)[number] | undefined;
        let near = 6;
        for (const j of track.jumps) {
          const d = Math.abs(j.takeoff - projection.s - length * Math.round((j.takeoff - projection.s) / length));
          if (d < near) {
            near = d;
            jump = j;
          }
        }
        beside(jump ? jump.landing + 0.45 : projection.s + 0.9, out, 0.5, 0.17);
        track.center.at(wrap(jump ? jump.landing : projection.s, length), point);
        drift.set(point.tx * 0.14, 0, point.tz * 0.14);
        label = jump ? 'Jump camera' : 'Trackside';
      } else if (kind === 'trackside') {
        beside(projection.s + 0.8, out, 0.38, 0.15);
        label = 'Trackside';
      } else {
        turn = (side * 2.4) % (Math.PI * 2);
        label = 'Orbit';
      }
    },
    frame: (dt, position, velocity, elapsed) => {
      const lens = LENS[kind];
      want.set(position.x + velocity.x * lens.lead, position.y + 0.03, position.z + velocity.z * lens.lead);
      if (fresh) aim.copy(want);
      else aim.lerp(want, damp(lens.follow, dt));
      if (kind === 'orbit') {
        const a = turn + elapsed * 0.55;
        const x = position.x + Math.sin(a) * ORBIT_RADIUS;
        const z = position.z + Math.cos(a) * ORBIT_RADIUS;
        eye.set(x, Math.max(position.y + 0.24, ground(x, z) + 0.1), z);
      } else if (kind === 'flyby') eye.addScaledVector(drift, dt);
      camera.position.copy(eye);
      camera.position.y = Math.max(eye.y, ground(eye.x, eye.z) + 0.08);
      camera.lookAt(aim);
      const flat = Math.hypot(position.x - eye.x, position.z - eye.z);
      leaving = !fresh && (dt > 0 ? flat > away : leaving);
      away = flat;
      const distance = Math.max(0.3, camera.position.distanceTo(aim));
      const fov = clamp((2 * Math.atan(lens.half / distance) * 180) / Math.PI, lens.min, lens.max);
      const next = fresh ? fov : camera.fov + (fov - camera.fov) * damp(3.5, dt);
      if (Math.abs(camera.fov - next) > 0.01) {
        camera.fov = next;
        camera.updateProjectionMatrix();
      }
      fresh = false;
    },
    lost: () => leaving && away > REACH[kind],
  };
};
