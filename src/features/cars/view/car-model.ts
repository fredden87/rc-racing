import * as THREE from 'three';
import type { Quality } from '@/shared/render';
import { disposeTree } from '@/shared/render';
import type { PowerType } from '@/features/powertrain';
import type { Pose, Vehicle } from '@/features/vehicle-dynamics';
import type { CarLook, CarSetup, CarSpec } from '../types';

export interface CarModel {
  /** Origin at the centre of gravity, body axes: +z forward, +y up, +x left. */
  readonly group: THREE.Group;
  /** Moves the group to the pose and animates wheels, arms, shocks, steering and antenna. */
  update(vehicle: Vehicle, pose: Pose, dt: number): void;
  /** Standing pose for the garage. `spin` turns the wheels, `steer` is -1..1. */
  idle(dt: number, steer: number): void;
  /** 0 = clean, 1 = caked. `color` is the linear RGB of the dirt. */
  setDirt(amount: number, color: readonly [number, number, number]): void;
  /** Exhaust outlet in group space, null on electric cars. */
  readonly exhaust: THREE.Vector3 | null;
  dispose(): void;
}

export const createCarModel = (spec: CarSpec, _power: PowerType, look: CarLook, setup: CarSetup, quality: Quality): CarModel => {
  const group = new THREE.Group();
  group.name = `${spec.id} ${setup.tire} ${quality}`;
  const livery = spec.liveries.find((l) => l.id === look.livery) ?? spec.liveries[0];
  const h = spec.chassis.hull;
  const paint = new THREE.MeshPhysicalMaterial({ color: look.custom?.base ?? livery?.base ?? '#cc5522', clearcoat: 1, roughness: 0.35 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(h.halfWidth * 0.5, h.halfLength * 1.2, 8, 16), paint);
  body.rotation.x = Math.PI / 2;
  body.castShadow = true;
  group.add(body);
  const rubber = new THREE.MeshStandardMaterial({ color: '#17181a', roughness: 0.9 });
  const wheels = [0, 1, 2, 3].map((i) => {
    const r = i < 2 ? spec.chassis.wheelRadiusFront : spec.chassis.wheelRadiusRear;
    const geo = new THREE.CylinderGeometry(r, r, r * 0.9, 24);
    geo.rotateZ(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, rubber);
    mesh.castShadow = true;
    mesh.rotation.order = 'YXZ';
    group.add(mesh);
    return mesh;
  });
  return {
    group,
    exhaust: null,
    update: (vehicle, pose) => {
      group.position.set(pose.position.x, pose.position.y, pose.position.z);
      group.quaternion.set(pose.rotation.x, pose.rotation.y, pose.rotation.z, pose.rotation.w);
      vehicle.wheels.forEach((w, i) => {
        const mesh = wheels[i];
        if (!mesh) return;
        mesh.position.set(w.mount.x, w.mount.y + w.compression, w.mount.z);
        mesh.rotation.set(w.angle, w.steer, 0);
      });
    },
    idle: () => undefined,
    setDirt: () => undefined,
    dispose: () => disposeTree(group),
  };
};
