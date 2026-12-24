import * as THREE from 'three';
import { fbm2, lerp, noise2, smoothstep } from '@/shared';
import type { Pool } from './detail';
import { bannerRect, sign } from './atlas';
import type { Canopy } from './foliage';
import type { Horizon } from './ground';
import { freeSpot } from './kit';
import type { Site } from './kit';
import { chair, figure, randomLook } from './people';
import { BRIGHT, crate, flag, hayBale, pitTable, sponsor, tyreStack } from './props';
import type { Kit } from './props';
import { crowd, dressing, facingTrack, hedge, paddock, spots, treeLine, venueRect } from './surroundings';
import type { Rect } from './surroundings';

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

const hills: Horizon = (x, z, beyond) => {
  const rise = smoothstep(7, 22, beyond) * 0.8 + smoothstep(28, 80, beyond) * 5.5;
  return rise * (0.45 + fbm2(x / 19, z / 19, 301, 4));
};

/** Where the sea starts on the far side of the gravel pit. */
const shore = (site: Site): number => site.bounds.z1 + 9;

/** Six masts, each with the middle of the pool it throws. Those on the near side stand behind the drivers. */
const mastSpots = (site: Site): { x: number; z: number; aimZ: number }[] => {
  const { core, track } = site;
  const { stand } = track.def;
  const out: { x: number; z: number; aimZ: number }[] = [];
  const w = core.x1 - core.x0;
  for (const near of [true, false])
    for (const t of [0.02, 0.5, 0.98]) {
      let x = core.x0 + w * t + (t < 0.5 ? -1.5 : t > 0.5 ? 1.5 : 0);
      // Drivers never have a lamp right in front of their eyes, or a mast through their stand.
      if (near && Math.abs(x - stand.x) < 6) x = stand.x + 6.5;
      out.push(near ? { x, z: Math.min(core.z0 - 4.6, stand.z - 2.4), aimZ: core.z0 + 3 } : { x, z: core.z1 + 4.2, aimZ: core.z1 - 3 });
    }
  return out;
};

/** Rows of lamps under the hall roof. */
const hallLamps = (site: Site): { x: number; z: number }[] => {
  const { core } = site;
  const out: { x: number; z: number }[] = [];
  for (let x = core.x0 + 1.5; x <= core.x1; x += 5.4) for (let z = core.z0 + 1; z <= core.z1; z += 5.6) out.push({ x, z });
  return out;
};

export const venueTerrain = (site: Site): Terrain => {
  const { venue } = site.track.def;
  const night = site.time === 'night';
  if (venue === 'hall')
    return {
      pools: hallLamps(site).map((p) => ({ ...p, radius: 4.4, strength: night ? 0.75 : 0.4 })),
      lamp: new THREE.Color('#e9eeff').multiplyScalar(night ? 0.75 : 0.45),
      horizon: () => 0,
    };
  if (venue === 'floodlit')
    return {
      pools: mastSpots(site).map((p) => ({ x: p.x, z: p.aimZ, radius: 11, strength: night ? 0.62 : 0.2 })),
      lamp: new THREE.Color('#dce8ff').multiplyScalar(night ? 1.15 : 0.6),
      horizon: hills,
    };
  if (venue === 'beach') {
    const sea = shore(site);
    return {
      pools: [],
      lamp: new THREE.Color(0),
      horizon: (x, z, beyond) => {
        const dunes = smoothstep(3, 12, beyond) * (0.3 + Math.max(0, fbm2(x / 8, z / 8, 307, 3) + 0.25) * 2.2) + smoothstep(30, 80, beyond) * 2.5;
        return lerp(dunes, -1.6, smoothstep(sea - 5, sea + 2, z));
      },
    };
  }
  return { pools: [], lamp: new THREE.Color(0), horizon: hills };
};

const still: VenueLife = { update: () => undefined, dispose: () => undefined };

const clayPark = (kit: Kit, canopy: Canopy, terrain: Terrain): VenueLife => {
  const { site, sets, shapes, rng } = kit;
  const rect = venueRect(kit, 6);
  const taken: [number, number, number][] = [];
  paddock(kit, rect, 4, taken);
  crowd(kit, rect, 12, taken);
  dressing(kit, rect, true);
  postAndRail(kit, rect, '#8b6b46');
  for (const [x, z] of spots(kit, rect, 14, 0.75, taken)) {
    const yaw = facingTrack(kit, x, z) + Math.PI / 2;
    hayBale(kit, x, site.height(x, z), z, yaw);
  }
  for (const [x, z] of spots(kit, rect, 6, 0.55, taken)) tyreStack(kit, x, site.height(x, z), z, rng.int(2, 3), rng.pick(BRIGHT));
  // The water bowser that keeps the clay damp between rounds, parked well off the track.
  for (const [x, z] of spots(kit, rect, 1, 1.4, taken)) {
    const y = site.height(x, z);
    sets.gloss.frame(x, y, z, 0.6);
    sets.gloss.part(shapes.wheel, '#2f6f9e', 0, 0.75, 0, 0.45, 1.3, 0.45, 0, 0, Math.PI / 2);
    sets.metal.frame(x, y, z, 0.6);
    for (const side of [-0.55, 0.55]) sets.metal.link(shapes.rod, '#55595f', side, 0, 0, side, 0.45, 0, 0.03);
    sets.matte.frame(x, y, z, 0.6);
    for (let i = 0; i < 5; i++) sets.matte.part(shapes.wheel, i % 2 ? '#2e6a3c' : '#255831', 0.95, 0.03 + i * 0.022, 0.1, 0.32 - i * 0.02, 0.025, 0.32 - i * 0.02);
  }
  for (const [x, z] of spots(kit, rect, 8, 0.6, taken)) crate(kit, x, site.height(x, z), z, rng.range(0, 3), rng.range(0.4, 0.65));
  treeLine(kit, canopy, rect, 40, '#8aa35a', (x, z) => outside(site, terrain, x, z), () => true);
  hedge(kit, canopy, rect.x0 - 1.4, rect.z1 + 1.4, rect.x1 + 1.4, rect.z1 + 1.4, 1.25);
  return still;
};

/** Height of the ground at any point, on the grid or out on the skirt. */
const outside = (site: Site, terrain: Terrain, x: number, z: number): number => {
  const { bounds } = site;
  const beyond = Math.hypot(Math.max(bounds.x0 - x, 0, x - bounds.x1), Math.max(bounds.z0 - z, 0, z - bounds.z1));
  return lerp(site.height(x, z), terrain.horizon(x, z, beyond), smoothstep(0, 4, beyond));
};

const postAndRail = (kit: Kit, rect: Rect, color: string): void => {
  const { site, sets, shapes } = kit;
  const corners: [number, number][] = [[rect.x0, rect.z0], [rect.x1, rect.z0], [rect.x1, rect.z1], [rect.x0, rect.z1]];
  for (let c = 0; c < 4; c++) {
    const [ax, az] = corners[c] as [number, number];
    const [bx, bz] = corners[(c + 1) % 4] as [number, number];
    const length = Math.hypot(bx - ax, bz - az);
    const n = Math.ceil(length / 2);
    let last: [number, number, number] | null = null;
    for (let i = 0; i <= n; i++) {
      const x = ax + ((bx - ax) * i) / n;
      const z = az + ((bz - az) * i) / n;
      const y = site.height(x, z);
      sets.matte.frame();
      sets.matte.part(shapes.box, color, x, y + 0.45, z, 0.1, 0.95, 0.1);
      if (last) for (const rise of [0.4, 0.75]) sets.matte.link(shapes.box, color, last[0], last[1] + rise, last[2], x, y + rise, z, 0.035, 0.09);
      last = [x, y, z];
    }
  }
};

const hall = (kit: Kit, night: boolean): VenueLife => {
  const { site, sets, shapes, rng } = kit;
  const rect = venueRect(kit, 4.6);
  const top = 6.4;
  const w = rect.x1 - rect.x0;
  const d = rect.z1 - rect.z0;
  const mx = (rect.x0 + rect.x1) / 2;
  const mz = (rect.z0 + rect.z1) / 2;
  const { shell } = sets;
  const walls = [
    { x: mx, z: rect.z0, nx: 0, nz: 1, length: w },
    { x: mx, z: rect.z1, nx: 0, nz: -1, length: w },
    { x: rect.x0, z: mz, nx: 1, nz: 0, length: d },
    { x: rect.x1, z: mz, nx: -1, nz: 0, length: d },
  ];
  walls.forEach((wall, index) => {
    const yaw = Math.atan2(wall.nx, wall.nz);
    shell.frame(wall.x, 0, wall.z, yaw);
    // Painted blockwork above timber wall bars, with the mats leaning at the bottom.
    shell.part(shapes.box, '#b9b4a6', 0, top / 2, -0.15, wall.length + 0.3, top, 0.2);
    shell.part(shapes.box, '#27374f', 0, 0.65, -0.03, wall.length, 1.3, 0.05);
    shell.part(shapes.box, '#f26a1b', 0, 1.36, -0.02, wall.length, 0.1, 0.05);
    for (let x = -wall.length / 2 + 0.4; x < wall.length / 2; x += 3.2) {
      shell.part(shapes.box, '#8d877a', x, top / 2, -0.03, 0.18, top, 0.06);
      const lit = night ? '#141b30' : '#cfe2f4';
      (night ? shell : sets.glow).frame(wall.x, 0, wall.z, yaw);
      (night ? shell : sets.glow).part(shapes.box, lit, x + 1.6, 4.7, -0.035, 2.1, 1.0, 0.02);
      shell.frame(wall.x, 0, wall.z, yaw);
      for (const bar of [-0.7, 0, 0.7]) shell.part(shapes.box, '#4a4a48', x + 1.6 + bar, 4.7, -0.02, 0.05, 1.04, 0.02);
    }
    for (let i = 0, x = -wall.length / 2 + 2.6; x < wall.length / 2 - 2; x += 4.6, i++) {
      const rx = Math.cos(yaw) * x;
      const rz = -Math.sin(yaw) * x;
      sign(sets.signs, bannerRect(sponsor(i + index * 2)), wall.x + rx + wall.nx * 0.03, 2.45, wall.z + rz + wall.nz * 0.03, wall.nx, wall.nz, 3, 0.75);
    }
    if (index > 1) {
      shell.frame(wall.x, 0, wall.z, yaw);
      shell.part(shapes.box, '#5b3b2a', wall.length * 0.3, 1.1, 0.01, 1.8, 2.2, 0.06);
      sets.glow.frame(wall.x, 0, wall.z, yaw);
      sets.glow.part(shapes.box, '#3ae07a', wall.length * 0.3, 2.45, 0.03, 0.5, 0.17, 0.02);
    }
  });
  // Roof with open steel trusses and hanging strip lights.
  shell.frame();
  shell.quad('#2c2f36', [rect.x0, 7.3, rect.z0, rect.x1, 7.3, rect.z0, rect.x1, 7.3, rect.z1, rect.x0, 7.3, rect.z1]);
  for (let x = rect.x0 + 2.4; x < rect.x1; x += 4.8) {
    for (const y of [6.35, 7.1]) shell.part(shapes.box, '#565c66', x, y, mz, 0.09, 0.09, d);
    let up = true;
    for (let z = rect.z0; z < rect.z1 - 0.9; z += 0.95, up = !up) shell.link(shapes.tube, '#565c66', x, up ? 6.35 : 7.1, z, x, up ? 7.1 : 6.35, z + 0.95, 0.025);
  }
  for (const lamp of hallLamps(site)) {
    shell.frame(lamp.x, 0, lamp.z);
    shell.part(shapes.box, '#3b3f47', 0, 6.08, 0, 1.6, 0.1, 0.42);
    for (const x of [-0.6, 0.6]) shell.link(shapes.tube, '#2a2d33', x, 6.1, 0, x, 6.4, 0, 0.012);
    sets.glow.frame(lamp.x, 0, lamp.z);
    sets.glow.part(shapes.box, new THREE.Color('#f4f7ff').multiplyScalar(night ? 4 : 2.6), 0, 6.02, 0, 1.45, 0.025, 0.32);
  }
  // Court lines of the sports floor, painted under everything and visible around the carpet.
  const court = venueRect(kit, 3.2);
  const floorLine = (ax: number, az: number, bx: number, bz: number): void => {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25);
    for (let i = 0; i < n; i++) {
      const x = ax + ((bx - ax) * (i + 0.5)) / n;
      const z = az + ((bz - az) * (i + 0.5)) / n;
      if (site.clearance(x, z) < 0.15) continue;
      const y = site.height(x, z) + 0.006;
      sets.paint.frame(x, y, z, Math.atan2(bx - ax, bz - az));
      const half = (bz - az === 0 ? Math.abs(bx - ax) : Math.abs(bz - az)) / n / 2 + 0.003;
      sets.paint.quad('#c9a13b', [0.025, 0, -half, -0.025, 0, -half, -0.025, 0, half, 0.025, 0, half]);
    }
  };
  floorLine(court.x0, court.z0, court.x1, court.z0);
  floorLine(court.x1, court.z0, court.x1, court.z1);
  floorLine(court.x1, court.z1, court.x0, court.z1);
  floorLine(court.x0, court.z1, court.x0, court.z0);
  floorLine(mx, court.z0, mx, court.z1);
  // Retractable bleachers along the far wall.
  for (let tier = 0; tier < 3; tier++) {
    const z = rect.z1 - 1.7 + tier * 0.55;
    const y = 0.35 + tier * 0.42;
    sets.matte.frame();
    sets.matte.part(shapes.box, '#8c6a41', mx, y, z, w * 0.7, 0.07, 0.4);
    sets.matte.part(shapes.box, '#39404c', mx, y / 2, z + 0.18, w * 0.7, y, 0.06);
    for (let x = mx - w * 0.33; x < mx + w * 0.33; x += 0.72) {
      if (rng.next() < 0.55 || !freeSpot(site, x, z, 0.4)) continue;
      figure(sets.matte, shapes, x, y - 0.46, z, Math.PI, randomLook(rng), 'sit', rng.range(0.93, 1.02));
    }
  }
  const taken: [number, number, number][] = [];
  const floor = venueRect(kit, 4.1);
  for (const [x, z] of spots(kit, floor, 8, 0.95, taken)) pitTable(kit, x, site.height(x, z), z, Math.round(facingTrack(kit, x, z) / (Math.PI / 2)) * (Math.PI / 2));
  for (const [x, z] of spots(kit, floor, 10, 0.5, taken)) {
    const yaw = facingTrack(kit, x, z);
    chair(sets.matte, shapes, x, site.height(x, z), z, yaw, rng.pick(BRIGHT));
    if (rng.next() < 0.7) figure(sets.matte, shapes, x, site.height(x, z), z, yaw, randomLook(rng), 'sit');
  }
  for (const [x, z] of spots(kit, floor, 10, 0.5, taken)) crate(kit, x, site.height(x, z), z, rng.range(0, 3), rng.range(0.35, 0.6));
  crowd(kit, floor, 5, taken);
  return still;
};

const garden = (kit: Kit, canopy: Canopy, terrain: Terrain): VenueLife => {
  const { site, sets, shapes, rng, cloth } = kit;
  const rect = venueRect(kit, 5.5);
  const stand = site.track.def.stand;
  const houseZ = Math.min(rect.z0, stand.z - 5);
  const yard: Rect = { ...rect, z0: houseZ };
  const taken: [number, number, number][] = [];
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
    gloss.frame(x, y, z);
    gloss.part(shapes.taper, '#b4603a', 0, size * 0.5, 0, size * 0.55, size, size * 0.55, Math.PI);
    matte.frame(x, y, z);
    matte.part(shapes.wheel, '#2c1d12', 0, size, 0, size * 0.48, 0.02, size * 0.48);
    matte.part(shapes.rock, '#3c6a2a', 0, size * 1.15, 0, size * 0.55, size * 0.3, size * 0.55);
    const bloom = rng.pick(['#d8432f', '#e9c02c', '#b45fb0', '#f0ece2', '#e8782a']);
    for (let i = 0; i < 9; i++) matte.part(shapes.bead, bloom, rng.range(-0.4, 0.4) * size, size * rng.range(1.25, 1.55), rng.range(-0.4, 0.4) * size, size * 0.1, size * 0.07, size * 0.1);
  };
  for (const x of [-6.1, -3.5, -0.9, 1.4, 3.8, 6.1]) pot(hx + x, outside(site, terrain, hx + x, houseZ), houseZ + 0.45, rng.range(0.28, 0.45));
  for (const [x, z] of spots(kit, yard, 16, 0.55, taken)) pot(x, site.height(x, z), z, rng.range(0.2, 0.42));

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
  spots(kit, yard, 3, 1.5, taken).forEach(([x, z], i) => {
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
  for (const [x, z] of spots(kit, yard, 1, 2, taken)) {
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
  hedge(kit, canopy, yard.x0 + 0.6, yard.z1 - 0.8, yard.x1 - 0.6, yard.z1 - 0.8, 0.75);
  treeLine(kit, canopy, yard, 34, '#93ad58', (x, z) => outside(site, terrain, x, z), (_x, z) => z > yard.z0 - 1 || z < yard.z0 - 9);
  return still;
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

const beach = (kit: Kit, canopy: Canopy, terrain: Terrain, root: THREE.Object3D): VenueLife => {
  const { site, sets, shapes, rng } = kit;
  const sea = shore(site);
  const rect = venueRect(kit, 5.5);
  const ground = (x: number, z: number): number => outside(site, terrain, x, z);
  const taken: [number, number, number][] = [];
  const normalMap = waves();
  normalMap.repeat.set(90, 45);
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(320, 160),
    new THREE.MeshStandardMaterial({ color: '#1f5566', roughness: 0.14, metalness: 0.1, normalMap, normalScale: new THREE.Vector2(0.55, 0.55) }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -0.5, sea - 4 + 80);
  water.receiveShadow = true;
  root.add(water);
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
  for (const [x, z] of spots(kit, rect, 14, 0.9, taken)) cluster(x, z, rng.range(0.25, 0.55));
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
  spots(kit, rect, 4, 1.6, taken).forEach(([x, z], i) => {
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
  for (const [x, z] of spots(kit, rect, 6, 0.55, taken)) tyreStack(kit, x, site.height(x, z), z, rng.int(2, 3), rng.pick(BRIGHT));
  treeLine(kit, canopy, rect, 12, '#7d8c52', ground, (_x, z) => z < sea - 8);
  return {
    update: (time) => {
      normalMap.offset.set(time * 0.006, -time * 0.017);
    },
    dispose: () => undefined,
  };
};

const BEAM_VERTEX = /* glsl */ `
varying float vAlong;
varying vec3 vNormalView;
varying vec3 vEye;
void main() {
  vAlong = position.y + 0.5;
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  vEye = -view.xyz;
  vNormalView = normalMatrix * normal;
  gl_Position = projectionMatrix * view;
}`;

const BEAM_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
varying float vAlong;
varying vec3 vNormalView;
varying vec3 vEye;
void main() {
  float facing = abs(dot(normalize(vNormalView), normalize(vEye)));
  float a = pow(facing, 2.5) * vAlong * vAlong * 0.16;
  gl_FragColor = vec4(uColor * a, a);
}`;

const floodlit = (kit: Kit, canopy: Canopy, terrain: Terrain, root: THREE.Object3D): VenueLife => {
  const { site, sets, shapes, rng, cloth } = kit;
  const night = site.time === 'night';
  const rect = venueRect(kit, 6.5);
  const ground = (x: number, z: number): number => outside(site, terrain, x, z);
  const centre = new THREE.Vector3((site.core.x0 + site.core.x1) / 2, 0, (site.core.z0 + site.core.z1) / 2);
  const beam = new THREE.ShaderMaterial({
    vertexShader: BEAM_VERTEX,
    fragmentShader: BEAM_FRAGMENT,
    uniforms: { uColor: new THREE.Uniform(new THREE.Color('#aac4ff').multiplyScalar(night ? 1 : 0.35)) },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const cone = new THREE.ConeGeometry(1, 1, 20, 1, true);
  const down = new THREE.Vector3();
  const height = 9;
  mastSpots(site).forEach((mast, i) => {
    const y = ground(mast.x, mast.z);
    const yaw = Math.atan2(centre.x - mast.x, centre.z - mast.z);
    sets.shell.frame(mast.x, y, mast.z, yaw);
    sets.shell.link(shapes.taper, '#787e87', 0, 0, 0, 0, height, 0, 0.11);
    sets.shell.part(shapes.box, '#4b5058', 0, height + 0.05, 0.05, 1.5, 0.08, 0.08);
    for (const x of [-0.55, 0, 0.55]) {
      sets.shell.part(shapes.box, '#30343b', x, height + 0.22, 0.08, 0.42, 0.34, 0.2, 0.55);
      sets.glow.frame(mast.x, y, mast.z, yaw);
      sets.glow.part(shapes.box, new THREE.Color('#eef4ff').multiplyScalar(night ? 7 : 1.6), x, height + 0.17, 0.19, 0.34, 0.26, 0.015, 0.55);
    }
    // Haze lit up under the lamps.
    const head = new THREE.Vector3(mast.x, y + height, mast.z);
    const aim = new THREE.Vector3(mast.x, 0, mast.aimZ);
    down.subVectors(aim, head);
    const length = down.length();
    const light = new THREE.Mesh(cone, beam);
    light.scale.set(3.6, length, 3.6);
    light.position.copy(head).add(aim).multiplyScalar(0.5);
    light.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), down.normalize());
    light.renderOrder = 2;
    root.add(light);
    // Four real lamps on the corner masts model the cars; the rest is baked into the ground.
    if (night && i % 3 !== 1) {
      const lamp = new THREE.PointLight('#dbe7ff', 95, 34, 1.8);
      lamp.position.set(mast.x + Math.sin(yaw) * 0.5, y + height - 0.2, mast.z + Math.cos(yaw) * 0.5);
      root.add(lamp);
    }
  });
  const taken: [number, number, number][] = mastSpots(site).map((m) => [m.x, m.z, 0.5]);
  // The clubhouse: a site cabin with lit windows.
  for (const [x, z] of spots(kit, rect, 1, 2.8, taken)) {
    const y = site.height(x, z);
    const yaw = Math.round(facingTrack(kit, x, z) / (Math.PI / 2)) * (Math.PI / 2);
    sets.shell.frame(x, y, z, yaw);
    sets.shell.part(shapes.box, '#2f5268', 0, 1.3, -0.3, 4.8, 2.6, 2.2);
    sets.shell.part(shapes.box, '#1c2630', 0, 2.66, -0.3, 5, 0.12, 2.4);
    sets.glow.frame(x, y, z, yaw);
    for (const wx of [-1.5, 0.1]) sets.glow.part(shapes.box, new THREE.Color('#ffcf85').multiplyScalar(night ? 2.2 : 0.9), wx, 1.5, 0.82, 1.15, 0.8, 0.02);
    sets.shell.part(shapes.box, '#1b2127', 1.6, 1.05, 0.81, 0.85, 2.1, 0.05);
    sign(sets.signs, bannerRect('venue'), x + Math.sin(yaw) * 0.85, y + 2.3, z + Math.cos(yaw) * 0.85, Math.sin(yaw), Math.cos(yaw), 2.6, 0.45);
  }
  // Strings of bulbs behind the stand.
  const stand = site.track.def.stand;
  const bulbs = new THREE.Color('#ffd695').multiplyScalar(night ? 4.5 : 1.4);
  const poleZ = stand.z - 2.9;
  for (let i = 0; i < 4; i++) {
    const ax = stand.x - 9 + i * 4.5;
    const ay = ground(ax, poleZ);
    sets.metal.frame();
    sets.metal.link(shapes.rod, '#55585f', ax, ay, poleZ, ax, ay + 2.9, poleZ, 0.03);
    if (i === 3) {
      cloth.bunting(BRIGHT, [stand.x - 9, ground(stand.x - 9, poleZ) + 2.55, poleZ], [ax, ay + 2.55, poleZ], 0.3);
      break;
    }
    sets.glow.frame();
    for (let k = 1; k < 12; k++) {
      const t = k / 12;
      sets.glow.part(shapes.bead, bulbs, ax + 4.5 * t, ay + 2.87 - 0.35 * 4 * t * (1 - t), poleZ, 0.028, 0.038, 0.028);
    }
  }
  // Windows of the houses across the allotments.
  for (let i = 0; i < 70; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = rng.range(38, 62);
    const x = centre.x + Math.cos(a) * r;
    const z = centre.z + Math.sin(a) * r;
    const y = ground(x, z);
    const towards = Math.atan2(centre.x - x, centre.z - z);
    sets.shell.frame(x, y, z, towards);
    if (i % 3 === 0) sets.shell.part(shapes.box, '#141722', 0, 1.8, 0, 4, 3.6, 3);
    sets.glow.frame(x, y, z, towards);
    sets.glow.part(shapes.box, new THREE.Color(rng.pick(['#ffcb7a', '#ffe0a8', '#bcd4ff'])).multiplyScalar(night ? 1.7 : 0.5), rng.range(-1.4, 1.4), rng.range(0.9, 3.4), 1.55, 0.4, 0.5, 0.02);
  }
  paddock(kit, rect, 3, taken);
  crowd(kit, rect, 11, taken);
  dressing(kit, rect, true);
  postAndRail(kit, rect, '#6c6f75');
  for (const [x, z] of spots(kit, rect, 10, 0.55, taken)) tyreStack(kit, x, site.height(x, z), z, rng.int(2, 3), rng.pick(BRIGHT));
  for (const [x, z] of spots(kit, rect, 6, 0.5, taken)) flag(kit, x, site.height(x, z), z, rng.pick(BRIGHT));
  treeLine(kit, canopy, rect, 30, '#6f8457', ground, () => true);
  return {
    update: () => undefined,
    dispose: () => {
      cone.dispose();
      beam.dispose();
    },
  };
};

export const dressVenue = (kit: Kit, canopy: Canopy, terrain: Terrain, root: THREE.Object3D): VenueLife => {
  const { venue } = kit.site.track.def;
  if (venue === 'hall') return hall(kit, kit.site.time === 'night');
  if (venue === 'backyard') return garden(kit, canopy, terrain);
  if (venue === 'beach') return beach(kit, canopy, terrain, root);
  if (venue === 'floodlit') return floodlit(kit, canopy, terrain, root);
  return clayPark(kit, canopy, terrain);
};
