import * as THREE from 'three';
import type { Rng } from '@/shared';
import { fbm2, noise2, smoothstep } from '@/shared';
import type { Canopy } from './foliage';
import type { Horizon } from './ground';
import { freeSpot } from './kit';
import { outside } from './outskirts';
import type { Terrain, VenueLife } from './outskirts';
import { figure, randomLook } from './people';
import type { Kit } from './props';
import { crowd, dressing, facingTrack, loose, occupied, paddock, spots } from './surroundings';
import { flakesAt, snowfall } from './snowfall';
import type { Rect } from '../types';

const SNOW = '#e9eff7';
/** Snow on the boughs: the leaves it is drawn with are greenish, so it is mixed the other way. */
const LOADED = '#e3c2ff';
const TIMBER = '#5b3d27';

/** The clearing lies in a bowl: the wood climbs on every side. */
export const woodedHills: Horizon = (x, z, beyond) => {
  const rise = smoothstep(6, 26, beyond) * 1.6 + smoothstep(24, 85, beyond) * 13;
  return rise * (0.55 + fbm2(x / 21, z / 21, 311, 4));
};

/** A spruce under snow: boughs in tiers that hang down, white on top and dark below. */
const spruce = (kit: Kit, canopy: Canopy, x: number, y: number, z: number, height: number, near: boolean): void => {
  const { sets, shapes, rng } = kit;
  sets.matte.frame(x, y, z).link(shapes.taper, '#3f2c1e', 0, -0.3, 0, 0, height * 0.9, 0, height * 0.022);
  const tiers = near ? 7 : 4;
  const wide = height * rng.range(0.19, 0.25);
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const r = wide * (1 - t) * rng.range(0.92, 1.08) + height * 0.02;
    const at = y + height * (0.16 + t * 0.8);
    const thick = (height / tiers) * 0.34;
    const coarse = near ? 1 : 2.1;
    canopy.crown(x, at, z, r, thick, r, near ? 30 : 9, rng.pick(['#26402c', '#2c4a33', '#223a2b']), coarse);
    canopy.crown(x, at + thick * 0.75, z, r * 0.86, thick * 0.55, r * 0.86, near ? 24 : 8, LOADED, coarse);
  }
};

/** A bare larch: it drops its needles in autumn, so only the twigs carry snow. */
const larch = (kit: Kit, x: number, y: number, z: number, height: number): void => {
  const { sets, shapes, rng } = kit;
  const s = sets.matte.frame(x, y, z);
  s.link(shapes.taper, '#6b4b36', 0, -0.3, 0, 0, height, 0, height * 0.018);
  for (let i = 0; i < 34; i++) {
    const t = 0.2 + (i / 34) * 0.76;
    const a = i * 2.4 + rng.range(-0.3, 0.3);
    const long = height * 0.3 * (1.04 - t) * rng.range(0.75, 1.2) + 0.12;
    const [bx, bz] = [Math.cos(a) * long, Math.sin(a) * long];
    const from = height * t;
    const tip = from + long * 0.16;
    s.link(shapes.taper, '#7a5842', 0, from, 0, bx, tip, bz, 0.034 * (1.3 - t));
    s.link(shapes.box, SNOW, bx * 0.12, from + long * 0.02 + 0.03, bz * 0.12, bx * 0.92, tip + 0.02, bz * 0.92, 0.05, 0.035);
    // Side twigs, hanging a little.
    for (const [on, turn] of [[0.45, 0.7], [0.7, -0.7]] as const) {
      const [sx, sy, sz] = [bx * on, from + (tip - from) * on, bz * on];
      s.link(shapes.taper, '#7a5842', sx, sy, sz, sx + Math.cos(a + turn) * long * 0.36, sy - 0.05, sz + Math.sin(a + turn) * long * 0.36, 0.013);
    }
  }
};

/** The wood round the clearing, thick close by and closing to a wall of trees up the slopes. */
const wood = (kit: Kit, canopy: Canopy, rect: Rect, height: (x: number, z: number) => number, free: (x: number, z: number) => boolean): void => {
  const { rng, site } = kit;
  const cx = (rect.x0 + rect.x1) / 2;
  const cz = (rect.z0 + rect.z1) / 2;
  const [hx, hz] = [(rect.x1 - rect.x0) / 2, (rect.z1 - rect.z0) / 2];
  const ring = (count: number, from: number, to: number, plant: (x: number, z: number) => void): void => {
    for (let i = 0; i < count; i++) {
      const a = ((i + rng.range(0.1, 0.9)) / count) * Math.PI * 2;
      const reach = Math.min(hx / Math.max(1e-3, Math.abs(Math.cos(a))), hz / Math.max(1e-3, Math.abs(Math.sin(a)))) + rng.range(from, to);
      const x = cx + Math.cos(a) * reach;
      const z = cz + Math.sin(a) * reach;
      if (free(x, z) && site.clearance(x, z) > 3) plant(x, z);
    }
  };
  ring(46, 2.5, 9, (x, z) => (rng.next() < 0.22 ? larch(kit, x, height(x, z), z, rng.range(5, 8)) : spruce(kit, canopy, x, height(x, z), z, rng.range(3.2, 7.5), true)));
  ring(150, 10, 46, (x, z) => spruce(kit, canopy, x, height(x, z), z, rng.range(5, 9), false));
};

/** Round logs on posts, a line of snow on every one. */
const logFence = (kit: Kit, rect: Rect): void => {
  const { site, sets, shapes } = kit;
  const corners = [[rect.x0, rect.z0], [rect.x1, rect.z0], [rect.x1, rect.z1], [rect.x0, rect.z1], [rect.x0, rect.z0]] as const;
  for (let c = 0; c < 4; c++) {
    const [ax, az] = corners[c] as readonly [number, number];
    const [bx, bz] = corners[c + 1] as readonly [number, number];
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2.4);
    for (let i = 0; i < n; i++) {
      const [px, pz, qx, qz] = [ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, ax + ((bx - ax) * (i + 1)) / n, az + ((bz - az) * (i + 1)) / n];
      const [py, qy] = [site.height(px, pz), site.height(qx, qz)];
      const s = sets.matte.frame();
      s.link(shapes.rod, TIMBER, px, py - 0.1, pz, px, py + 0.92, pz, 0.06);
      s.part(shapes.dome, SNOW, px, py + 0.91, pz, 0.085, 0.07, 0.085);
      for (const up of [0.42, 0.78]) {
        s.link(shapes.rod, '#76553a', px, py + up, pz, qx, qy + up, qz, 0.045);
        s.link(shapes.box, SNOW, px, py + up + 0.045, pz, qx, qy + up + 0.045, qz, 0.06, 0.035);
      }
    }
  }
};

/** The forester's hut where the club warms up: logs, a thick roof of snow, lit windows and a smoking chimney pipe. Faces local +z. */
const hut = (kit: Kit, x: number, y: number, z: number, yaw: number, lit: boolean): void => {
  const { sets, shapes } = kit;
  const [w, d, tall] = [6.4, 4.2, 2.3];
  const s = sets.matte.frame(x, y, z, yaw);
  s.part(shapes.box, '#6d6a66', 0, 0.1, 0, w + 0.3, 0.6, d + 0.3);
  s.part(shapes.box, '#4a3120', 0, 0.3 + tall / 2, 0, w - 0.1, tall, d - 0.1);
  for (let i = 0; i < 10; i++) {
    const h = 0.42 + i * 0.23;
    for (const side of [-1, 1]) {
      s.link(shapes.rod, i % 2 ? '#7b5636' : '#6f4c2f', -w / 2 - 0.2, h, (side * d) / 2, w / 2 + 0.2, h, (side * d) / 2, 0.12);
      s.link(shapes.rod, i % 2 ? '#74502f' : '#7d5a3a', (side * w) / 2, h, -d / 2 - 0.2, (side * w) / 2, h, d / 2 + 0.2, 0.12);
    }
  }
  // Roof: two slopes, the snow on them thicker than the boards.
  const pitch = 0.62;
  const slope = (d / 2 + 0.7) / Math.cos(pitch);
  const ridge = 0.3 + tall + Math.tan(pitch) * (d / 2);
  for (const side of [-1, 1]) {
    const mz = (side * (d / 2 + 0.7)) / 2;
    const my = ridge - Math.tan(pitch) * Math.abs(mz) + 0.1;
    s.part(shapes.box, '#4d3524', 0, my, mz, w + 1.2, 0.09, slope, side * pitch);
    s.part(shapes.box, SNOW, 0, my + 0.17, mz, w + 1.3, 0.26, slope + 0.1, side * pitch);
  }
  for (const side of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const h = (i / 6) * (ridge - tall - 0.3);
      s.part(shapes.box, '#6a482d', (side * (w - 0.1)) / 2, 0.3 + tall + h + 0.1, 0, 0.1, 0.24, d * (1 - i / 6));
    }
  s.part(shapes.box, '#8b2f26', 0.2, 1.25, d / 2 + 0.13, 0.95, 1.9, 0.08);
  s.part(shapes.box, '#5d5148', 0.2, 0.2, d / 2 + 0.6, 1.5, 0.2, 0.8);
  sets.metal.frame(x, y, z, yaw).link(shapes.rod, '#3c3f42', -1.7, ridge - 0.6, -0.5, -1.7, ridge + 0.9, -0.5, 0.11);
  sets.glow.frame(x, y, z, yaw);
  for (const at of [-1.9, 2.1]) {
    sets.matte.frame(x, y, z, yaw).part(shapes.box, '#d9cdb8', at, 1.55, d / 2 + 0.12, 1.12, 0.96, 0.06);
    sets.glow.part(shapes.box, new THREE.Color('#ffc676').multiplyScalar(lit ? 2.6 : 0.8), at, 1.55, d / 2 + 0.16, 0.92, 0.76, 0.04);
    sets.matte.part(shapes.box, '#d9cdb8', at, 1.55, d / 2 + 0.19, 0.05, 0.78, 0.03);
    sets.matte.part(shapes.box, '#d9cdb8', at, 1.55, d / 2 + 0.19, 0.94, 0.05, 0.03);
    sets.matte.part(shapes.box, SNOW, at, 1.09, d / 2 + 0.2, 1.1, 0.08, 0.16);
  }
};

/** Three balls, a carrot and a marshal's hat. */
const snowman = (kit: Kit, x: number, y: number, z: number, yaw: number, rng: Rng): void => {
  const { sets, shapes } = kit;
  const s = sets.matte.frame(x, y, z, yaw);
  const k = rng.range(0.85, 1.1);
  for (const [up, r] of [[0.3, 0.38], [0.82, 0.28], [1.22, 0.19]] as const) s.part(shapes.ball, '#eef3f9', 0, up * k, 0, r * k, r * k * 0.95, r * k);
  s.link(shapes.cone, '#e8762a', 0, 1.22 * k, 0.17 * k, 0, 1.2 * k, 0.42 * k, 0.035);
  for (const side of [-1, 1]) {
    s.part(shapes.bead, '#1c1e21', side * 0.07 * k, 1.28 * k, 0.17 * k, 0.022, 0.022, 0.022);
    s.link(shapes.taper, '#4a3524', side * 0.24 * k, 0.86 * k, 0, side * 0.62 * k, 1.08 * k, 0.05, 0.016);
  }
  for (const up of [0.72, 0.84, 0.96]) s.part(shapes.bead, '#1c1e21', 0, up * k, 0.27 * k, 0.024, 0.024, 0.024);
  s.part(shapes.wheel, '#f26a1b', 0, 1.38 * k, 0, 0.22 * k, 0.03, 0.22 * k);
  s.part(shapes.wheel, '#f26a1b', 0, 1.47 * k, 0, 0.13 * k, 0.17, 0.13 * k);
};

/** A fire basket with split logs beside it and two or three people warming their hands. */
const fire = (kit: Kit, x: number, y: number, z: number): void => {
  const { sets, shapes, rng } = kit;
  const m = sets.metal.frame(x, y, z);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    m.link(shapes.rod, '#2c2d2f', Math.cos(a) * 0.17, 0.3, Math.sin(a) * 0.17, Math.cos(a) * 0.27, 0.72, Math.sin(a) * 0.27, 0.012);
  }
  for (const a of [0.4, 2.5, 4.6]) m.link(shapes.rod, '#2c2d2f', 0, 0.34, 0, Math.cos(a) * 0.24, 0, Math.sin(a) * 0.24, 0.016);
  sets.glow.frame(x, y, z);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const r = 0.04 + (i % 3) * 0.06;
    sets.glow.part(shapes.cone, new THREE.Color(i % 2 ? '#ffb347' : '#ff7a26').multiplyScalar(3.2), Math.cos(a) * r, 0.6 + (i % 4) * 0.05, Math.sin(a) * r, 0.055, rng.range(0.22, 0.42), 0.055);
  }
  sets.matte.frame(x + 0.9, y, z - 0.3, 0.5);
  for (let row = 0; row < 3; row++) for (let i = 0; i < 5 - row; i++) sets.matte.part(shapes.rod, i % 2 ? '#a9794d' : '#8c6440', (i - (4 - row) / 2) * 0.17, 0.08 + row * 0.14, 0, 0.08, 0.5, 0.08, Math.PI / 2);
  for (const a of [0.3, 1.9, 3.4]) figure(sets.matte, shapes, x - Math.sin(a) * 1, y, z - Math.cos(a) * 1, a, randomLook(rng), 'stand');
};

export const winterWood = (kit: Kit, canopy: Canopy, terrain: Terrain, root: THREE.Object3D): VenueLife => {
  const { site, sets, shapes, rng } = kit;
  const rect = site.track.venue;
  const lit = site.time === 'dusk' || site.time === 'night';
  const height = (x: number, z: number): number => outside(site, terrain, x, z);
  const taken = occupied(kit);

  logFence(kit, rect);
  // The hut stands past the far corner, looking down at the track.
  const [hx, hz] = [rect.x0 + 9, rect.z1 + 4.4];
  hut(kit, hx, height(hx, hz), hz, Math.PI, lit);
  paddock(kit);
  loose(kit);
  crowd(kit, rect, 10, taken);
  dressing(kit, rect, true);
  for (const [x, z] of spots(kit, rect, 1, 1.5, taken, 1.6, true)) fire(kit, x, site.height(x, z), z);
  for (const [x, z] of spots(kit, rect, 3, 0.5, taken, 1.4, true)) snowman(kit, x, site.height(x, z), z, facingTrack(kit, x, z), rng);
  // What the shovels threw aside, along the fence.
  for (let i = 0; i < 60; i++) {
    const long = rng.next() < 0.5;
    const x = long ? rng.range(rect.x0, rect.x1) : rng.pick([rect.x0 + 0.1, rect.x1 - 0.1]);
    const z = long ? rng.pick([rect.z0 + 0.1, rect.z1 - 0.1]) : rng.range(rect.z0, rect.z1);
    if (!freeSpot(site, x, z, 0.9)) continue;
    const size = rng.range(0.35, 0.8) * (0.8 + 0.3 * noise2(x, z, 9));
    sets.matte.frame(x, site.height(x, z) - 0.05, z, rng.range(0, 3)).part(shapes.dome, '#e2e9f2', 0, 0, 0, size * 1.5, size * 0.55, size);
  }
  wood(kit, canopy, rect, height, (x, z) => Math.hypot(x - hx, z - hz) > 6);
  return snowfall(root, flakesAt(site.time), lit ? '#efe9ee' : '#ffffff');
};
