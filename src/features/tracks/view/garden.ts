import type { Canopy } from './foliage';
import { outside, still } from './outskirts';
import type { Terrain, VenueLife } from './outskirts';
import { chair, figure, randomLook } from './people';
import { BRIGHT } from './props';
import type { Kit } from './props';
import { crowd, facingTrack, hedge, occupied, spots, treeLine } from './surroundings';
import { HEDGE_IN } from '../venue';

/** The garden behind a house, with a shed, parasols and flower pots. */
export const garden = (kit: Kit, canopy: Canopy, terrain: Terrain): VenueLife => {
  const { site, sets, shapes, rng, cloth } = kit;
  const yard = site.track.venue;
  const stand = site.track.def.stand;
  const houseZ = yard.z0;
  const taken = occupied(kit);
  const { matte, gloss, shell, metal } = sets;
  // The house behind the drivers.
  const hx = stand.x + 1;
  shell.frame(hx, outside(site, terrain, hx, houseZ), houseZ);
  shell.part(shapes.box, '#b4694a', 0, 2.6, -1.6, 13, 5.2, 3.2);
  shell.part(shapes.box, '#d8d2c4', 0, 0.3, 0.02, 13.05, 0.6, 0.06);
  for (const x of [-4.8, -2.2, 2.6, 5]) {
    for (const y of [1.55, 3.75]) {
      shell.part(shapes.box, '#f2efe6', x, y, 0.02, 1.5, 1.25, 0.08);
      gloss.frame(hx, outside(site, terrain, hx, houseZ), houseZ);
      gloss.part(shapes.box, '#28374a', x, y, 0.07, 1.34, 1.09, 0.03);
      gloss.part(shapes.box, '#f2efe6', x, y, 0.095, 0.05, 1.09, 0.02);
      shell.part(shapes.box, '#8a8378', x, y - 0.68, 0.09, 1.65, 0.08, 0.2);
    }
  }
  shell.part(shapes.box, '#2f4a3c', 0.2, 1.1, 0.03, 1.15, 2.2, 0.08);
  shell.part(shapes.bead, '#d9b24a', 0.62, 1.05, 0.11, 0.05, 0.05, 0.05);
  shell.quad('#6e3b30', [-7, 5.1, 0.45, 7, 5.1, 0.45, 7, 6.9, -1.6, -7, 6.9, -1.6]);
  shell.quad('#5c3129', [7, 5.1, -3.65, -7, 5.1, -3.65, -7, 6.9, -1.6, 7, 6.9, -1.6]);
  for (const x of [-6.5, 6.5]) {
    shell.triangle('#a65f43', x < 0 ? [x, 5.1, -3.2, x, 5.1, 0, x, 6.9, -1.6] : [x, 5.1, 0, x, 5.1, -3.2, x, 6.9, -1.6]);
  }
  shell.part(shapes.box, '#8f4f38', 3.6, 6.8, -1.7, 0.6, 1.2, 0.6);
  shell.part(shapes.rod, '#3b4046', -6.35, 2.55, 0.08, 0.06, 5.1, 0.06);
  // Patio paving and flower pots along the wall.
  matte.frame(hx, outside(site, terrain, hx, houseZ), houseZ);
  for (let x = -6; x <= 6; x += 0.8) for (const z of [0.45, 1.25]) matte.part(shapes.box, rng.pick(['#9d968a', '#a8a196', '#918a7e']), x, 0.012, z, 0.77, 0.03, 0.77);
  const pot = (x: number, y: number, z: number, size: number): void => {
    matte.frame(x, y, z);
    const clay = rng.pick(['#b06440', '#a85a38', '#ba7050']);
    matte.part(shapes.pot, clay, 0, 0, 0, size, size, size, 0, rng.range(0, 3));
    matte.part(shapes.wheel, '#2c1d12', 0, size * 0.93, 0, size * 0.49, 0.02, size * 0.49);
    canopy.crown(x, y + size * 1.12, z, size * 0.5, size * 0.3, size * 0.5, 26, rng.pick(['#5c8a3c', '#4f7c39', '#6d9446']), 0.8);
    const bloom = rng.pick(['#d8432f', '#e9c02c', '#b45fb0', '#f0ece2', '#e8782a']);
    for (let i = 0; i < 11; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = Math.sqrt(rng.next()) * 0.5 * size;
      const [fx, fz] = [Math.cos(a) * r, Math.sin(a) * r];
      const top = size * (1.48 - (r / size) ** 2 * 0.9) + rng.range(-0.02, 0.03);
      const petal = size * rng.range(0.07, 0.1);
      matte.link(shapes.rod, '#4c7330', fx * 0.7, size * 1.1, fz * 0.7, fx, top, fz, 0.004);
      for (let k = 0; k < 5; k++) {
        const turn = a + (k / 5) * Math.PI * 2;
        matte.part(shapes.bead, bloom, fx + Math.cos(turn) * petal * 0.75, top, fz + Math.sin(turn) * petal * 0.75, petal * 0.62, petal * 0.2, petal * 0.62);
      }
      matte.part(shapes.bead, bloom === '#e9c02c' ? '#7a4a1c' : '#e8b92e', fx, top + petal * 0.12, fz, petal * 0.38, petal * 0.28, petal * 0.38);
    }
  };
  for (const x of [-6.1, -3.5, -0.9, 1.4, 3.8, 6.1]) pot(hx + x, outside(site, terrain, hx + x, houseZ), houseZ + 0.45, rng.range(0.28, 0.45));
  for (const f of site.track.furniture) if (f.kind === 'pot') pot(f.x, site.height(f.x, f.z), f.z, f.size);

  // Larch-lap fence on three sides.
  const panel = (ax: number, az: number, bx: number, bz: number): void => {
    const length = Math.hypot(bx - ax, bz - az);
    const yaw = Math.atan2(bx - ax, bz - az);
    const n = Math.ceil(length / 0.16);
    for (let i = 0; i < n; i++) {
      const x = ax + ((bx - ax) * (i + 0.5)) / n;
      const z = az + ((bz - az) * (i + 0.5)) / n;
      const y = outside(site, terrain, x, z);
      shell.frame(x, y, z, yaw);
      shell.part(shapes.box, i % 3 === 0 ? '#8a6238' : '#99703f', (i % 2) * 0.026, 0.8, 0, 0.02, 1.6, length / n + 0.03);
      if (i % 12 === 0) shell.part(shapes.box, '#5c4026', 0, 0.88, 0, 0.11, 1.76, 0.11);
    }
  };
  panel(yard.x0, yard.z0, yard.x0, yard.z1);
  panel(yard.x0, yard.z1, yard.x1, yard.z1);
  panel(yard.x1, yard.z1, yard.x1, yard.z0);

  // Garden tables under parasols.
  spots(kit, yard, 3, 1.5, taken, 2.3).forEach(([x, z], i) => {
    const y = site.height(x, z);
    metal.frame(x, y, z);
    metal.link(shapes.rod, '#d8d8d4', 0, 0, 0, 0, 2.25, 0, 0.025);
    matte.frame(x, y, z);
    matte.part(shapes.wheel, '#e6e2d6', 0, 0.72, 0, 0.55, 0.035, 0.55);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const b = ((k + 1) / 8) * Math.PI * 2;
      const color = k % 2 ? '#f1ebdc' : i % 2 ? '#2f6f8a' : '#d9572b';
      const rim = [Math.cos(a) * 1.3, 1.95, -Math.sin(a) * 1.3, Math.cos(b) * 1.3, 1.95, -Math.sin(b) * 1.3];
      matte.triangle(color, [...rim, 0, 2.3, 0]);
      matte.triangle(color, [...rim.slice(3, 6), ...rim.slice(0, 3), 0, 2.3, 0]);
    }
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + i;
      const cx = x + Math.sin(a) * 0.95;
      const cz = z + Math.cos(a) * 0.95;
      chair(matte, shapes, cx, y, cz, a + Math.PI, '#e8e4da');
      if (rng.next() < 0.65) figure(matte, shapes, cx, y, cz, a + Math.PI, randomLook(rng), 'sit', rng.range(0.7, 1));
    }
  });
  // Shed, coiled hose, the sprinkler (switched off for race day) and a watering can.
  for (const [x, z] of spots(kit, yard, 1, 2, taken, 2.55)) {
    const y = site.height(x, z);
    const yaw = Math.round(facingTrack(kit, x, z) / (Math.PI / 2)) * (Math.PI / 2);
    shell.frame(x, y, z, yaw);
    shell.part(shapes.box, '#5f7a63', 0, 1.0, 0, 2.6, 2.0, 2.0);
    shell.quad('#3f4448', [-1.45, 1.95, 1.2, 1.45, 1.95, 1.2, 1.45, 2.55, -1.1, -1.45, 2.55, -1.1]);
    shell.part(shapes.box, '#40543f', 0.4, 0.9, 1.02, 0.9, 1.8, 0.05);
  }
  for (const [x, z] of spots(kit, yard, 2, 0.6, taken)) {
    const y = site.height(x, z);
    matte.frame(x, y, z);
    for (let i = 0; i < 4; i++) matte.part(shapes.wheel, i % 2 ? '#e0a52a' : '#2e7440', 0, 0.03 + i * 0.025, 0, 0.32 - i * 0.02, 0.028, 0.32 - i * 0.02);
    gloss.frame(x + 0.5, y, z);
    gloss.part(shapes.rod, '#2a7b4a', 0, 0.04, 0, 0.09, 0.08, 0.09);
    for (const a of [0, 2.1, 4.2]) gloss.link(shapes.rod, '#2a7b4a', 0, 0.08, 0, Math.cos(a) * 0.18, 0.02, Math.sin(a) * 0.18, 0.015);
  }
  for (const [x, z] of spots(kit, yard, 2, 0.45, taken)) {
    gloss.frame(x, site.height(x, z), z, rng.range(0, 6));
    gloss.part(shapes.rod, '#2f6fb0', 0, 0.17, 0, 0.13, 0.3, 0.13);
    gloss.link(shapes.taper, '#2f6fb0', 0, 0.1, 0.1, 0, 0.34, 0.42, 0.03);
    gloss.link(shapes.tube, '#2f6fb0', 0, 0.3, -0.12, 0, 0.42, 0, 0.018);
    gloss.link(shapes.tube, '#2f6fb0', 0, 0.42, 0, 0, 0.3, 0.12, 0.018);
  }
  // Bunting strung across the garden end.
  for (const [ax, bx] of [[yard.x0 + 0.2, (yard.x0 + yard.x1) / 2], [(yard.x0 + yard.x1) / 2, yard.x1 - 0.2]] as const) {
    cloth.bunting(BRIGHT, [ax, outside(site, terrain, ax, yard.z1) + 2.3, yard.z1 - 0.2], [bx, outside(site, terrain, bx, yard.z1) + 2.3, yard.z1 - 0.2], 0.35);
    metal.frame();
    for (const x of [ax, bx]) metal.link(shapes.rod, '#77767a', x, outside(site, terrain, x, yard.z1), yard.z1 - 0.2, x, outside(site, terrain, x, yard.z1) + 2.34, yard.z1 - 0.2, 0.025);
  }
  crowd(kit, yard, 7, taken);
  hedge(kit, canopy, yard.x0 + 0.6, yard.z1 - HEDGE_IN, yard.x1 - 0.6, yard.z1 - HEDGE_IN, 0.75);
  treeLine(kit, canopy, yard, 34, '#93ad58', (x, z) => outside(site, terrain, x, z), (_x, z) => z > yard.z0 - 1 || z < yard.z0 - 9);
  return still;
};
