import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { quat, vec3 } from '@/shared';
import { createOnBoard } from './onboard';

const flat = () => 0;
const looks = (turn: THREE.Quaternion) => new THREE.Vector3(0, 0, -1).applyQuaternion(turn);
const posed = (pitch: number, yaw: number, y = 0.06) => {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
  return { position: vec3(3, y, 2), rotation: { ...quat(), x: q.x, y: q.y, z: q.z, w: q.w } };
};
const calm = { hull: { roof: 0.075, halfLength: 0.2 }, trick: false, back: false, fresh: true };

describe('on-board camera', () => {
  it('sits over the roof and looks where the car goes, or back', () => {
    const cam = createOnBoard();
    cam.update(0, posed(0, Math.PI / 2), { ...calm, course: Math.PI / 2 }, flat);
    expect(cam.eye.y).toBeGreaterThan(0.18);
    expect(looks(cam.turn).x).toBeGreaterThan(0.95);
    expect(looks(cam.turn).y).toBeLessThan(0);
    cam.update(0.016, posed(0, Math.PI / 2), { ...calm, fresh: false, back: true, course: Math.PI / 2 }, flat);
    expect(looks(cam.turn).x).toBeLessThan(-0.95);
    expect(looks(cam.turn).y).toBeLessThan(0);
  });

  it('nods less than the car does, but turns right over with it in a trick', () => {
    const nose = -0.4;
    const cam = createOnBoard();
    cam.update(0, posed(0, 0), { ...calm, course: 0 }, flat);
    const rest = Math.asin(looks(cam.turn).y);
    for (let i = 0; i < 60; i++) cam.update(1 / 60, posed(nose, 0), { ...calm, fresh: false, course: 0 }, flat);
    const up = Math.asin(looks(cam.turn).y) - rest;
    expect(up).toBeGreaterThan(0.15);
    expect(up).toBeLessThan(0.35);
    // Once round in 0.7 s: the picture has to be upside down when the car is.
    let lowest = 1;
    for (let i = 0; i <= 42; i++) {
      cam.update(1 / 60, posed((-i / 42) * Math.PI * 2, 0, 1.5), { ...calm, fresh: false, trick: true, course: 0 }, flat);
      lowest = Math.min(lowest, new THREE.Vector3(0, 1, 0).applyQuaternion(cam.turn).y);
    }
    expect(lowest).toBeLessThan(-0.9);
  });

  it('never goes into the ground when the car lies on its roof', () => {
    const cam = createOnBoard();
    cam.update(0, posed(Math.PI, 0, 0.08), { ...calm, course: 0 }, flat);
    expect(cam.eye.y).toBeGreaterThan(0.04);
  });
});
