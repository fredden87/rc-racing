import * as THREE from 'three';
import { damp } from '@/shared';
import type { Pose } from '@/features/vehicle-dynamics';

/** On a short mast over the roof, a third of half the length behind the middle of the car: the bonnet is in the picture. */
const MAST = 0.08;
const BEHIND = 0.33;
/** Looks down over the bonnet by this much, radians. */
const DOWN = 0.13;
/** How much of the car's lean and nod reaches the picture: all of it makes people seasick, none makes the car a tripod. */
const LEAN = 0.6;
export const ONBOARD_FOV = 74;
/** Where the picture is sharp, metres ahead. */
const SHARP = 1.3;
const LOWEST = 0.05;

const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);
/** A camera looks along its own -z, a car drives along its +z. */
const FORWARD = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI).multiply(new THREE.Quaternion().setFromAxisAngle(RIGHT, -DOWN));
const BACKWARD = new THREE.Quaternion().setFromAxisAngle(RIGHT, -DOWN);

export interface OnBoard {
  readonly eye: THREE.Vector3;
  readonly turn: THREE.Quaternion;
  /** A point in front of the car to focus on. */
  readonly sharp: THREE.Vector3;
  /** `course` is where the car heads, whichever way up it is. `trick` lets the picture go all the way round with it. */
  update(dt: number, pose: Pose, view: { readonly course: number; readonly hull: { readonly roof: number; readonly halfLength: number }; readonly trick: boolean; readonly back: boolean; readonly fresh: boolean }, ground: (x: number, z: number) => number): void;
}

/** The camera a driver tapes to the roof. */
export const createOnBoard = (): OnBoard => {
  const eye = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const sharp = new THREE.Vector3();
  const body = new THREE.Quaternion();
  const level = new THREE.Quaternion();
  const held = new THREE.Quaternion();
  let follow = LEAN;
  return {
    eye,
    turn,
    sharp,
    update: (dt, { position: p, rotation: q }, { course, hull, trick, back, fresh }, ground) => {
      body.set(q.x, q.y, q.z, q.w);
      level.setFromAxisAngle(UP, course);
      follow = fresh ? LEAN : follow + ((trick ? 1 : LEAN) - follow) * damp(trick ? 14 : 5, dt);
      level.slerp(body, follow);
      if (fresh) held.copy(level);
      else held.slerp(level, damp(20, dt));
      eye.set(0, hull.roof + MAST, -hull.halfLength * BEHIND).applyQuaternion(body);
      eye.set(eye.x + p.x, eye.y + p.y, eye.z + p.z);
      eye.y = Math.max(eye.y, ground(eye.x, eye.z) + LOWEST);
      turn.copy(held).multiply(back ? BACKWARD : FORWARD);
      sharp.set(0, 0, -SHARP).applyQuaternion(turn).add(eye);
    },
  };
};
