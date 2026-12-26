import * as THREE from 'three';
import type { Vec3 } from '@/shared';
import { el } from '@/shared';
import type { View } from '@/shared/render';

/** Metres above the car: clear of the body and most of the aerial. */
const ABOVE = 0.3;

export interface CarMarker {
  readonly node: HTMLElement;
  /** Points at the car, whatever stands in front of it. Null puts the marker away. */
  update(car: Readonly<Vec3> | null): void;
}

/** From the drivers' stand six cars are toys in the distance: an arrow says which one listens to you. */
export const createMarker = (view: View): CarMarker => {
  const node = el('i', { class: 'hud-marker', attrs: { 'aria-hidden': 'true' } });
  const at = new THREE.Vector3();
  node.hidden = true;
  return {
    node,
    update: (car) => {
      const { camera, frame } = view;
      if (car) {
        camera.updateMatrixWorld();
        at.set(car.x, car.y + ABOVE, car.z).project(camera);
      }
      const hide = !car || at.z > 1 || Math.abs(at.x) > 1 || Math.abs(at.y) > 1;
      if (node.hidden !== hide) node.hidden = hide;
      if (!hide) node.style.transform = `translate(${((frame.left + (0.5 + at.x / 2) * frame.width) * 100).toFixed(2)}cqw, ${((frame.top + (0.5 - at.y / 2) * frame.height) * 100).toFixed(2)}cqh)`;
    },
  };
};
