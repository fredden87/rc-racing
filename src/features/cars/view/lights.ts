import * as THREE from 'three';
import type { BodyStyle } from '../types';
import type { Dims } from './dims';
import type { V3 } from './geometry';
import { at, Mesher } from './geometry';
import type { BodyShape } from './shapes';
import type { Profile } from './shell';

/** Lamps of the light kit, clipped on in front and glued under the wing or onto the tail. */
export interface CarLights {
  readonly meshes: readonly THREE.Mesh[];
  /** Red lamps flare up while the car brakes. */
  brake(on: boolean): void;
  /** Throws light on the ground ahead, 0 for none. Call before the shaders are compiled. */
  shine(strength: number, group: THREE.Group): void;
}

/** Front lamps: distance from the middle, metres behind the tip of the nose, and radius. */
const FRONT: Record<BodyStyle, V3> = {
  buggy2: [0.0165, 0.04, 0.0062],
  buggy4: [0.02, 0.045, 0.0066],
  truggy: [0.032, 0.035, 0.008],
  monster: [0.07, 0.035, 0.0125],
  shortcourse: [0.082, 0.05, 0.0095],
  touring: [0.058, 0.045, 0.0072],
  drift: [0.066, 0.03, 0.0072],
  rally: [0.062, 0.03, 0.0078],
  crawler: [0.03, 0.03, 0.0085],
  formula: [0.0135, 0.075, 0.005],
};
/** Brighter than white, so that they bloom. */
const WHITE = new THREE.Color('#f3f6ff').multiplyScalar(5);
const RED = new THREE.Color('#ff1208').multiplyScalar(1.6);
const BRAKING = new THREE.Color('#ff1a0c').multiplyScalar(7);

const REACH = 9;
const CONE = 0.6;
/** The light comes from well above the lamps: from their own height it would only graze the ground. */
const RAISED = 0.45;

/** The black housings go to the plastic of the close-up model. */
export const createCarLights = (housings: Mesher, d: Dims, shape: BodyShape, profile: Profile): CarLights => {
  const white = new Mesher();
  const red = new Mesher();
  const [x, back, radius] = FRONT[d.style];
  const z = profile.zMax - back;
  const y = Math.max(profile.topAt(z, x), d.deck) + radius * 0.85;
  const { wing } = shape;
  const tail = shape.stations[0];
  for (const side of [1, -1]) {
    housings.add(new THREE.CylinderGeometry(radius * 1.12, radius * 0.7, radius * 1.7, 12), '#15171a', at(side * x, y, z, Math.PI / 2));
    white.add(new THREE.SphereGeometry(radius * 0.94, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2), '#ffffff', at(side * x, y, z + radius * 0.8, Math.PI / 2, 0, 0, 1, 0.45, 1));
    const [half, ry, rz] = wing ? [wing.span * 0.32, wing.y - 0.006, wing.z - wing.chord * 0.55] : [(tail?.w1 ?? 0.05) * 0.78, ((tail?.y0 ?? 0) + (tail?.y1 ?? 0)) / 2, profile.zMin - 0.002];
    housings.add(new THREE.BoxGeometry(0.028, 0.0085, 0.006), '#15171a', at(side * half, ry, rz + 0.002));
    red.add(new THREE.BoxGeometry(0.024, 0.0055, 0.004), '#ffffff', at(side * half, ry, rz - 0.0015));
  }
  const front = new THREE.MeshBasicMaterial({ color: WHITE });
  const rear = new THREE.MeshBasicMaterial({ color: RED });
  let braking = false;
  let beam: THREE.SpotLight | null = null;
  return {
    meshes: [new THREE.Mesh(white.build(), front), new THREE.Mesh(red.build(), rear)],
    brake: (on) => {
      if (on === braking) return;
      braking = on;
      rear.color.copy(on ? BRAKING : RED);
    },
    shine: (strength, group) => {
      if (!beam) {
        if (strength <= 0) return;
        beam = new THREE.SpotLight('#eef2ff', 0, REACH, CONE, 1, 0.8);
        beam.position.set(0, y + RAISED, profile.zMax - 0.1);
        beam.target.position.set(0, y, profile.zMax + 3.2);
        group.add(beam, beam.target);
      }
      beam.intensity = strength;
    },
  };
};
