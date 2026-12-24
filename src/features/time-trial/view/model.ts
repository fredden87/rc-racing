import * as THREE from 'three';
import { quat, vec3 } from '@/shared';
import type { Quality } from '@/shared/render';
import { carById, buildCar, createCarModel, defaultSetup } from '@/features/cars';
import type { PowerType } from '@/features/powertrain';
import type { Track } from '@/features/tracks';
import type { Pose } from '@/features/vehicle-dynamics';
import type { Ghost } from '../ghost';
import type { StoredRecord } from '../records';

const OPACITY = 0.4;
const PALE = new THREE.Color('#cfe4f2');

export interface GhostCar {
  readonly group: THREE.Group;
  /** Shows the car `t` seconds into the lap of a ghost, at `fade` 0..1 of its usual strength. */
  show(ghost: Ghost, t: number, dt: number, fade: number): void;
  hide(): void;
  dispose(): void;
}

/** What a ghost car looks like. */
export type GhostLook = Pick<StoredRecord, 'carId' | 'livery' | 'number'>;

/** A recorded car as a pale, see-through shell that casts no shadow. */
export const createGhostCar = (look: GhostLook, power: PowerType, track: Track, quality: Quality): GhostCar => {
  const spec = carById(look.carId);
  const setup = defaultSetup(spec);
  const model = createCarModel(spec, power, { livery: look.livery, custom: null, number: look.number }, setup, quality);
  // A car that is never stepped: it only tells the model how its wheels stand and turn.
  const car = buildCar(spec, power, setup, track.ground, track.barriers);
  const pose: Pose = { position: vec3(), rotation: quat() };
  const next: Pose = { position: vec3(), rotation: quat() };

  // Own copies of the materials, so the real cars stay solid.
  const copies = new Map<THREE.Material, THREE.Material>();
  const strength = new Map<THREE.Material, number>();
  const ghostly = (original: THREE.Material): THREE.Material => {
    let copy = copies.get(original);
    if (copy) return copy;
    copy = original.clone();
    // Clones drop shader hooks, and the car's paint depends on them.
    copy.onBeforeCompile = original.onBeforeCompile;
    copy.customProgramCacheKey = original.customProgramCacheKey;
    copy.transparent = true;
    copy.depthWrite = false;
    const tinted = copy as Partial<THREE.MeshStandardMaterial>;
    tinted.color?.lerp(PALE, 0.6);
    tinted.emissive?.set('#1c3346');
    copies.set(original, copy);
    strength.set(copy, original.opacity);
    return copy;
  };
  model.group.traverse((object) => {
    const mesh = object as Partial<THREE.Mesh>;
    object.castShadow = false;
    object.receiveShadow = false;
    if (Array.isArray(mesh.material)) mesh.material = mesh.material.map(ghostly);
    else if (mesh.material) mesh.material = ghostly(mesh.material);
  });
  model.group.visible = false;

  car.place(track.def.stand.x, track.def.stand.z, 0);

  return {
    group: model.group,
    show: (ghost, t, dt, fade) => {
      ghost.pose(t, pose);
      ghost.pose(t + 0.1, next);
      const vx = (next.position.x - pose.position.x) * 10;
      const vy = (next.position.y - pose.position.y) * 10;
      const vz = (next.position.z - pose.position.z) * 10;
      car.velocity.x = vx;
      car.velocity.y = vy;
      car.velocity.z = vz;
      const q = pose.rotation;
      const forward = vx * 2 * (q.x * q.z + q.w * q.y) + vz * (1 - 2 * (q.x * q.x + q.y * q.y));
      const heading = (p: Pose): number => {
        const r = p.rotation;
        return Math.atan2(2 * (r.x * r.z + r.w * r.y), 1 - 2 * (r.x * r.x + r.y * r.y));
      };
      let turn = heading(next) - heading(pose);
      turn -= Math.PI * 2 * Math.round(turn / (Math.PI * 2));
      const steer = THREE.MathUtils.clamp(Math.atan((turn * 10 * car.params.wheelbase) / Math.max(1, forward)), -0.45, 0.45);
      for (const w of car.wheels) {
        w.omega = forward / w.radius;
        w.angle = (w.angle + w.omega * dt) % (Math.PI * 2);
        w.steer = w.front ? steer : 0;
      }
      model.update(car, pose, dt);
      const opacity = OPACITY * fade;
      for (const [material, base] of strength) material.opacity = base * opacity;
      model.group.visible = opacity > 0.01;
    },
    hide: () => {
      model.group.visible = false;
    },
    dispose: () => {
      model.group.removeFromParent();
      model.dispose();
      for (const [original, copy] of copies) {
        original.dispose();
        copy.dispose();
      }
    },
  };
};
