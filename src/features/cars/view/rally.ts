import * as THREE from 'three';
import type { Dims } from './dims';
import type { Mesher } from './geometry';
import { at } from './geometry';
import type { Profile } from './shell';

const LAMP = 0.0112;
const HOUSING = '#17191c';
const LENS = '#f7f1dc';

/** What a rally car wears over its shell: four spotlights on a bar across the nose, and a flap behind every wheel. */
export const dressRally = (plastic: Mesher, d: Dims, profile: Profile, paint: string): void => {
  const z = profile.zMax - 0.004;
  const y = profile.topAt(z - 0.006, 0) + LAMP * 1.02;
  plastic.add(new THREE.BoxGeometry(0.114, 0.004, 0.006), HOUSING, at(0, y - LAMP * 0.95, z - 0.008));
  for (const x of [-0.0435, -0.0145, 0.0145, 0.0435]) {
    plastic.add(new THREE.CylinderGeometry(LAMP, LAMP * 0.72, 0.014, 20), HOUSING, at(x, y, z - 0.004, Math.PI / 2));
    plastic.add(new THREE.SphereGeometry(LAMP * 0.86, 18, 5, 0, Math.PI * 2, 0, Math.PI / 2), LENS, at(x, y, z + 0.0028, Math.PI / 2, 0, 0, 1, 0.3, 1));
    // The tape over the glass that keeps stones from breaking it.
    plastic.add(new THREE.BoxGeometry(LAMP * 1.7, 0.0016, 0.0012), HOUSING, at(x, y, z + 0.0062));
  }
  const top = d.floor + 0.008;
  const bottom = 0.008 - d.cgHeight;
  for (const axle of [d.front, d.rear])
    for (const side of [1, -1]) plastic.add(new THREE.BoxGeometry(axle.width * 1.05, top - bottom, 0.0016), paint, at(side * (axle.half - axle.width * 0.1), (top + bottom) / 2, axle.z - axle.radius - 0.009, 0.16));
};
