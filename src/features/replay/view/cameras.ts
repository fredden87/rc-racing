import * as THREE from 'three';
import type { LinePoint, Projection, Track } from '@/features/tracks';
import { postBoard } from '@/features/tracks';
import type { Vec3 } from '@/shared';
import { clamp, damp, smoothstep, wrap } from '@/shared';
import type { CarSample } from '../recorder';
import type { ShotKind } from '../shots';

/** The edit never picks 'free': that camera is in the viewer's hands. */
export type CameraKind = ShotKind | 'free';
import { inSight } from '../sight';

/** Half the height of the picture at the car, and the lens limits in degrees, per kind of shot. */
const LENS: Readonly<Record<CameraKind, { half: number; min: number; max: number; follow: number; lead: number }>> = {
  stand: { half: 0.6, min: 2.2, max: 34, follow: 9, lead: 0.1 },
  trackside: { half: 0.42, min: 14, max: 52, follow: 16, lead: 0.03 },
  post: { half: 0.7, min: 11, max: 46, follow: 11, lead: 0.08 },
  flyby: { half: 0.62, min: 14, max: 58, follow: 18, lead: 0.02 },
  orbit: { half: 0.36, min: 30, max: 48, follow: 30, lead: 0 },
  free: { half: 1, min: 38, max: 38, follow: 30, lead: 0 },
};
/** From the stand the picture opens wide, to tell where on the track it is, and closes in on the car. */
const WIDE = 0.9;
const CLOSING = 2.2;
/** Beyond this a car is a speck even through the lens, and the camera moves on. */
const REACH: Readonly<Record<CameraKind, number>> = { stand: Infinity, trackside: 8, post: 13, flyby: 9, orbit: Infinity, free: Infinity };
/** How near and far the free camera goes, metres. */
const NEAR = 0.45;
const FAR = 7;
const ORBIT_RADIUS = 0.95;
/** Height at which the body of a car is looked for: a roof above the edging is not enough. */
const BODY = 0.04;
/** Seconds a car may be hidden behind a hill or the edging before the camera gives up. */
const HIDDEN = 0.4;

export interface ReplayCamera {
  readonly label: string;
  /** Takes up a new position, chosen from where the car will be. */
  cut(kind: CameraKind, anchor: Pick<CarSample, 'position'>, side: number): void;
  /** Turns the free camera about the car. */
  look(turn: number, tilt: number, zoom: number): void;
  /** Aims at the car. `elapsed` is the time since the shot began. */
  frame(dt: number, position: Readonly<Vec3>, velocity: Readonly<Vec3>, elapsed: number): void;
  /** True when the car is leaving a fixed camera far behind, or is hidden from it. */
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
  // Whatever can hide a car: the lie of the land, the edging, the marshals and the number boards beside them.
  const scene = { ground: track.ground, barriers: track.barriers, marshals: track.marshals.flatMap((m) => [m, postBoard(track, m)]) };
  let kind: CameraKind = 'stand';
  /** The free camera as seen from the car: bearing, height angle and distance. */
  const hand = { turn: 0, tilt: 0.3, distance: 1.4 };
  let label = '';
  let fresh = true;
  let turn = 0;
  let away = 0;
  let leaving = false;
  let hidden = 0;
  let lift = 0;
  const probe = { x: 0, y: 0, z: 0 };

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

  /** Whether a camera at `eye` sees a car come up to distance `s` and pass it. */
  const watches = (s: number): boolean => {
    for (const back of [5, 3.5, 2, 0.8, 0]) {
      track.center.at(wrap(s - back, length), point);
      probe.x = point.x;
      probe.y = point.y + BODY;
      probe.z = point.z;
      if (!inSight(scene, eye, probe)) return false;
    }
    return true;
  };
  /** A step in front of the marshal, towards the track, and `along` metres to the side. */
  const atPost = (post: Track['marshals'][number], along: number): void => {
    track.center.at(post.s, point);
    const dx = point.x - post.x;
    const dz = point.z - post.z;
    const l = Math.hypot(dx, dz) || 1;
    const x = post.x + (dx / l) * 0.35 + point.tx * along;
    const z = post.z + (dz / l) * 0.35 + point.tz * along;
    eye.set(x, ground(x, z) + 0.8, z);
  };
  /** As `beside`, but from the other side or higher up when something is in the way of a car at `s`. */
  const spot = (at: number, out: number, clear: number, height: number, s: number): void => {
    for (const up of [0, 0.15, 0.35, 0.6])
      for (const side of [out, -out]) {
        beside(at, side, clear, height + up);
        if (watches(s)) return;
      }
  };

  return {
    get label() {
      return label;
    },
    look: (by, tilt, zoom) => {
      hand.turn += by;
      hand.tilt = clamp(hand.tilt + tilt, 0.02, 1.45);
      hand.distance = clamp(hand.distance * zoom, NEAR, FAR);
    },
    cut: (next, anchor, side) => {
      const taken = next === 'free' && kind !== 'free';
      kind = next;
      fresh = true;
      drift.set(0, 0, 0);
      hidden = 0;
      lift = 0;
      const p = anchor.position;
      if (next === 'free') {
        label = 'Free camera';
        if (!taken) return;
        // Takes over from where the last camera stood, if a good deal nearer than the stand.
        const x = camera.position.x - p.x;
        const z = camera.position.z - p.z;
        const flat = Math.hypot(x, z);
        hand.turn = Math.atan2(x, z);
        hand.tilt = clamp(Math.atan2(camera.position.y - p.y, flat), 0.08, 1.2);
        hand.distance = clamp(flat, 0.9, 2.2);
        return;
      }
      track.center.project(p.x, p.z, projection);
      track.center.at(projection.s, point);
      // Outside of the corner: positive curvature turns left, so the outside is on the right.
      const out = Math.abs(point.curvature) > 0.08 ? -Math.sign(point.curvature) : side % 2 === 0 ? 1 : -1;
      if (kind === 'stand') {
        const stand = track.def.stand;
        eye.set(stand.x, ground(stand.x, stand.z) + stand.height + 1.15, stand.z);
        label = "Drivers' stand";
      } else if (kind === 'post') {
        // The nearest post that sees the car, looking past either side of the marshal if need be.
        let best = -1;
        let beyond = 0;
        let near = REACH.post - 1;
        track.marshals.forEach((m, i) => {
          for (const along of [0, -0.5, 0.5]) {
            atPost(m, along);
            const d = Math.hypot(eye.x - p.x, eye.z - p.z);
            if (d >= near || !watches(projection.s)) continue;
            near = d;
            best = i;
            beyond = along;
            break;
          }
        });
        const post = track.marshals[best];
        if (post) {
          atPost(post, beyond);
          label = `Marshal post ${best + 1}`;
        } else {
          kind = 'trackside';
          spot(projection.s + 0.8, out, 0.38, 0.15, projection.s);
          label = 'Trackside';
        }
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
        spot(jump ? jump.landing + 0.45 : projection.s + 0.9, out, 0.5, 0.17, jump ? jump.landing : projection.s);
        track.center.at(wrap(jump ? jump.landing : projection.s, length), point);
        drift.set(point.tx * 0.14, 0, point.tz * 0.14);
        label = jump ? 'Jump camera' : 'Trackside';
      } else if (kind === 'trackside') {
        spot(projection.s + 0.8, out, 0.38, 0.15, projection.s);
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
        // Rises over the edging and the hills it meets on its way round.
        probe.x = position.x;
        probe.y = position.y + 0.05;
        probe.z = position.z;
        const low = eye.y;
        let need = 0;
        while (need < 1.2 && !inSight(scene, eye, probe)) {
          need += 0.1;
          eye.y = low + need;
        }
        lift = fresh || need > lift ? need : lift + (need - lift) * damp(2, dt);
        eye.y = low + lift;
      } else if (kind === 'flyby') eye.addScaledVector(drift, dt);
      else if (kind === 'free') {
        const flat = Math.cos(hand.tilt) * hand.distance;
        eye.set(position.x + Math.sin(hand.turn) * flat, position.y + Math.sin(hand.tilt) * hand.distance, position.z + Math.cos(hand.turn) * flat);
      }
      camera.position.copy(eye);
      camera.position.y = Math.max(eye.y, ground(eye.x, eye.z) + 0.08);
      camera.lookAt(aim);
      const flat = Math.hypot(position.x - eye.x, position.z - eye.z);
      if (kind === 'trackside' || kind === 'post' || kind === 'flyby') {
        probe.x = position.x;
        probe.y = position.y + BODY;
        probe.z = position.z;
        hidden = inSight(scene, camera.position, probe) ? 0 : hidden + dt;
      }
      leaving = !fresh && (dt > 0 ? flat > away : leaving);
      away = flat;
      const distance = Math.max(0.3, camera.position.distanceTo(aim));
      const half = kind === 'stand' ? lens.half + WIDE * (1 - smoothstep(0.3, CLOSING, elapsed)) : lens.half;
      const fov = clamp((2 * Math.atan(half / distance) * 180) / Math.PI, lens.min, lens.max);
      const next = fresh ? fov : camera.fov + (fov - camera.fov) * damp(3.5, dt);
      if (Math.abs(camera.fov - next) > 0.01) {
        camera.fov = next;
        camera.updateProjectionMatrix();
      }
      fresh = false;
    },
    lost: () => hidden > HIDDEN || (leaving && away > REACH[kind]),
  };
};
