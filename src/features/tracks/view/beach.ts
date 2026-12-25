import type * as THREE from 'three';
import { noise2 } from '@/shared';
import type { Canopy } from './foliage';
import type { Site } from './kit';
import { openWater, outside } from './outskirts';
import type { Terrain, VenueLife } from './outskirts';
import { chair, figure, randomLook } from './people';
import { BRIGHT } from './props';
import type { Kit } from './props';
import { crowd, dressing, facingTrack, loose, occupied, spots, treeLine } from './surroundings';

/** Where the sea starts on the far side of the gravel pit. */
export const shore = (site: Site): number => site.bounds.z1 + 9;

/** The old gravel pit by the sea. */
export const beach = (kit: Kit, canopy: Canopy, terrain: Terrain, root: THREE.Object3D): VenueLife => {
  const { site, sets, shapes, rng } = kit;
  const sea = shore(site);
  const rect = site.track.venue;
  const ground = (x: number, z: number): number => outside(site, terrain, x, z);
  const taken = occupied(kit);
  const water = openWater(root, sea - 4, -0.5);
  // Foam where the sea runs up the sand.
  for (let x = -70; x < 70; x += 1.1) {
    const z = sea - 2.45 + noise2(x * 0.3, 0, 411) * 0.5;
    sets.shell.frame(x, -0.47, z, rng.range(-0.1, 0.1));
    sets.shell.quad('#e8eee8', [0, 0, -0.06, -0.7, 0, -0.01, 0, 0, 0.14, 0.7, 0, 0.01]);
  }
  const rocks = ['#8a8478', '#6f6a61', '#9a9284', '#5f5c55'];
  const cluster = (x: number, z: number, size: number): void => {
    sets.matte.frame(x, ground(x, z), z);
    for (let i = 0; i < 5; i++) {
      const r = size * rng.range(0.25, i === 0 ? 1 : 0.6);
      sets.matte.part(shapes.rock, rng.pick(rocks), rng.range(-size, size), r * 0.35, rng.range(-size, size), r, r * rng.range(0.55, 0.85), r * rng.range(0.7, 1.2), rng.range(0, 3), rng.range(0, 3), rng.range(0, 1));
    }
  };
  for (const f of site.track.furniture) if (f.kind === 'rocks') cluster(f.x, f.z, f.size);
  loose(kit);
  for (let i = 0; i < 40; i++) {
    const x = rng.range(rect.x0 - 16, rect.x1 + 16);
    cluster(x, sea - rng.range(2.6, 4.6), rng.range(0.3, 0.9));
  }
  // Driftwood.
  for (const [x, z] of spots(kit, rect, 9, 0.9, taken)) {
    const yaw = rng.range(0, 6.3);
    sets.matte.frame(x, ground(x, z), z, yaw);
    sets.matte.link(shapes.taper, '#a89c86', 0, 0.09, -0.7, 0.05, 0.11, 0.7, 0.09);
    sets.matte.link(shapes.taper, '#b5a992', 0, 0.1, 0.1, 0.35, 0.28, 0.45, 0.045);
    sets.matte.link(shapes.taper, '#b5a992', 0, 0.1, -0.2, -0.3, 0.2, 0.05, 0.035);
  }
  // Striped windbreaks and a couple of parasols.
  spots(kit, rect, 4, 1.6, taken, 1.35).forEach(([x, z], i) => {
    const yaw = facingTrack(kit, x, z);
    const y = site.height(x, z);
    sets.matte.frame(x, y, z, yaw);
    for (let k = 0; k < 8; k++) {
      const a = -1.2 + k * 0.3;
      const color = k % 2 ? '#f1ebdc' : (BRIGHT[i % BRIGHT.length] ?? '#f26a1b');
      sets.matte.quad(color, [a, 0.12, -0.9, a + 0.3, 0.12, -0.9, a + 0.3, 0.95, -0.9, a, 0.95, -0.9]);
      sets.matte.quad(color, [a + 0.3, 0.12, -0.9, a, 0.12, -0.9, a, 0.95, -0.9, a + 0.3, 0.95, -0.9]);
    }
    for (let k = 0; k <= 4; k++) sets.matte.link(shapes.rod, '#7a5a35', -1.2 + k * 0.6, 0, -0.9, -1.2 + k * 0.6, 1.05, -0.9, 0.022);
    chair(sets.matte, shapes, x, y, z, yaw, rng.pick(BRIGHT));
    figure(sets.matte, shapes, x, y, z, yaw, randomLook(rng), 'sit');
  });
  // What is left of the gravel works: a conveyor over its stockpiles.
  const wx = rect.x1 + 7;
  const wz = (rect.z0 + rect.z1) / 2 - 2;
  const wy = ground(wx, wz);
  sets.matte.frame(wx, wy, wz);
  sets.matte.part(shapes.cone, '#8d8272', 0, 1.1, 0, 2.6, 2.4, 2.6);
  sets.matte.part(shapes.cone, '#a08c6c', 1.4, 0.7, 4.2, 1.9, 1.5, 1.9);
  sets.shell.frame(wx, wy, wz);
  sets.shell.link(shapes.box, '#8c5a32', 0.3, 0.5, -7, 0.1, 3.7, -0.4, 0.7, 0.16);
  sets.shell.link(shapes.box, '#26272a', 0.3, 0.62, -7, 0.1, 3.82, -0.4, 0.55, 0.06);
  for (const t of [0.3, 0.65, 0.92]) {
    const z = -7 + 6.6 * t;
    for (const side of [-0.3, 0.3]) sets.shell.link(shapes.box, '#a8642f', side * 2.2, 0, z, side, 0.5 + 3.2 * t, z, 0.08);
  }
  sets.shell.frame(wx - 1, ground(wx - 1, wz - 9), wz - 9, 0.3);
  sets.shell.part(shapes.box, '#b7b1a2', 0, 1.1, 0, 2.4, 2.2, 1.8);
  sets.shell.part(shapes.box, '#8a3f2a', 0, 2.28, 0, 2.7, 0.16, 2.1);
  // A timber groyne running into the water.
  for (let z = sea - 4.5; z < sea + 7; z += 0.45) {
    sets.shell.frame(rect.x0 - 3, -0.5, z);
    sets.shell.part(shapes.box, '#4d3a28', 0, 0.45 + rng.range(-0.12, 0.12), 0, 0.2, 1.1, 0.24);
  }
  crowd(kit, rect, 8, taken);
  dressing(kit, rect, true);
  treeLine(kit, canopy, rect, 12, '#7d8c52', ground, (_x, z) => z < sea - 8, ['broad', 'bush']);
  return {
    update: water,
    dispose: () => undefined,
  };
};
