import * as THREE from 'three';
import { lerp, noise2, smoothstep } from '@/shared';
import type { Pool } from './detail';
import type { Horizon } from './ground';
import type { Site } from './kit';

/** What the ground has to know about the venue before it is built. */
export interface Terrain {
  readonly pools: readonly Pool[];
  /** Colour and strength of the baked lamp light. */
  readonly lamp: THREE.Color;
  readonly horizon: Horizon;
}

export interface VenueLife {
  update(time: number): void;
  dispose(): void;
}

/** Height of the ground at any point, on the grid or out on the skirt. */
export const outside = (site: Site, terrain: Terrain, x: number, z: number): number => {
  const { bounds } = site;
  const beyond = Math.hypot(Math.max(bounds.x0 - x, 0, x - bounds.x1), Math.max(bounds.z0 - z, 0, z - bounds.z1));
  return lerp(site.height(x, z), terrain.horizon(x, z, beyond), smoothstep(0, 4, beyond));
};

/** Tileable ripples for the sea. */
const waves = (): THREE.DataTexture => {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const h = (x: number, y: number): number => noise2((x / size) * 8, (y / size) * 8, 401, 8) + 0.5 * noise2((x / size) * 19, (y / size) * 19, 403, 19);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const nx = (h(x - 1, y) - h(x + 1, y)) * 2.2;
      const ny = (h(x, y - 1) - h(x, y + 1)) * 2.2;
      const l = Math.hypot(nx, ny, 1);
      data.set([Math.round((nx / l) * 127 + 128), Math.round((ny / l) * 127 + 128), Math.round((1 / l) * 127 + 128), 255], (y * size + x) * 4);
    }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
};

/** The sea from `z` outwards. Returns what moves its waves. */
export const openWater = (root: THREE.Object3D, z: number, level: number): ((time: number) => void) => {
  const normalMap = waves();
  normalMap.repeat.set(90, 45);
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(320, 160),
    new THREE.MeshStandardMaterial({ color: '#1f5566', roughness: 0.14, metalness: 0.1, normalMap, normalScale: new THREE.Vector2(0.55, 0.55) }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, level, z + 80);
  water.receiveShadow = true;
  root.add(water);
  return (time) => {
    normalMap.offset.set(time * 0.006, -time * 0.017);
  };
};

/** A venue in which nothing moves by itself. */
export const still: VenueLife = { update: () => undefined, dispose: () => undefined };
