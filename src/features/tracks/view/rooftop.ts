import * as THREE from 'three';
import { bannerRect, sign } from './atlas';
import { freeSpot } from './kit';
import type { Site } from './kit';
import type { VenueLife } from './outskirts';
import { still } from './outskirts';
import type { Kit } from './props';
import { sponsor, trackCone } from './props';
import { crowd, dressing, facingTrack, loose, occupied, paddock, spots } from './surroundings';

/** How far below the roof the street lies, m. */
export const STREET = 23;
const LAMP = 6.4;
const FLOOR = 3.3;
const CONCRETE = '#a9a69d';

/** The lamps of the car park: along both long sides, clear of the view from the stand. Each lights the ground towards the middle. */
export const deckLamps = (site: Site): { x: number; z: number; aimX: number; aimZ: number }[] => {
  const { venue: rect, def } = site.track;
  const out: { x: number; z: number; aimX: number; aimZ: number }[] = [];
  for (const near of [true, false])
    for (const t of [0.12, 0.5, 0.88]) {
      let x = rect.x0 + (rect.x1 - rect.x0) * t;
      // Not right in front of the drivers, or through their stand.
      if (near && Math.abs(x - def.stand.x) < 6) x = def.stand.x + 6.5;
      const z = near ? rect.z0 + 0.5 : rect.z1 - 0.5;
      out.push({ x, z, aimX: x, aimZ: z + (near ? 8 : -5) });
    }
  return out;
};

/** The wall round the roof, with a rail on top and yellow and black boards at the corners. */
const parapet = (kit: Kit): void => {
  const { site, sets, shapes } = kit;
  const { x0, z0, x1, z1 } = site.track.venue;
  const corners: [number, number][] = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  corners.forEach(([ax, az], c) => {
    const [bx, bz] = corners[(c + 1) % 4] as [number, number];
    const length = Math.hypot(bx - ax, bz - az);
    const yaw = Math.atan2(bx - ax, bz - az);
    // Panels of cast concrete with a joint between them.
    const n = Math.round(length / 3.6);
    const piece = length / n;
    sets.shell.frame(ax, 0, az, yaw);
    for (let i = 0; i < n; i++) sets.shell.part(shapes.box, i % 3 === 1 ? '#a19e95' : CONCRETE, -0.13, 0.42, (i + 0.5) * piece, 0.2, 0.96, piece - 0.05);
    sets.shell.part(shapes.box, '#8d8a82', -0.13, 0.42, length / 2, 0.14, 0.9, length);
    sets.shell.part(shapes.box, '#bdb9ae', -0.13, 0.93, length / 2, 0.3, 0.08, length + 0.3);
    sets.metal.frame(ax, 0, az, yaw);
    for (let i = 0; i <= n; i++) sets.metal.link(shapes.rod, '#6e747b', -0.13, 0.95, Math.min(length - 0.05, i * piece + 0.02), -0.13, 1.28, Math.min(length - 0.05, i * piece + 0.02), 0.022);
    sets.metal.link(shapes.rod, '#7c838a', -0.13, 1.28, 0, -0.13, 1.28, length, 0.03);
  });
};

/** The head of the stairs and the lift, with the number of the deck over its door. */
const stairhead = (kit: Kit, x: number, z: number, yaw: number, lit: boolean): void => {
  const { sets, shapes } = kit;
  const s = sets.shell.frame(x, 0, z, yaw);
  s.part(shapes.box, '#b3aea2', 0, 1.35, 0, 4.4, 2.7, 2.6);
  s.part(shapes.box, '#d9622b', 0, 2.42, 1.31, 4.4, 0.42, 0.04);
  s.part(shapes.box, '#6f6d68', 0, 2.76, 0, 4.7, 0.14, 2.9);
  s.part(shapes.box, '#3d4247', 1.25, 1, 1.32, 0.95, 2, 0.05);
  s.part(shapes.box, '#8d959b', -0.75, 1.02, 1.32, 1.5, 2.04, 0.05);
  s.part(shapes.box, '#5b6268', -0.75, 1.02, 1.35, 0.03, 2, 0.02);
  s.part(shapes.box, '#7e8285', -1, 3.15, -0.3, 1.5, 0.7, 1.2);
  sets.glow.frame(x, 0, z, yaw);
  sets.glow.part(shapes.box, new THREE.Color('#ffd9a0').multiplyScalar(lit ? 3 : 0.8), 0.3, 2.08, 1.4, 0.7, 0.08, 0.14);
  sets.glow.part(shapes.box, new THREE.Color('#ffcf85').multiplyScalar(lit ? 1.6 : 0.6), 1.25, 1.45, 1.36, 0.28, 0.6, 0.02);
  sign(sets.signs, bannerRect('venue'), x + Math.sin(yaw) * 1.36, 2.42, z + Math.cos(yaw) * 1.36, Math.sin(yaw), Math.cos(yaw), 1.6, 0.36);
};

/** A square-ended vent of the decks below, with its louvres. */
const vent = (kit: Kit, x: number, z: number, yaw: number): void => {
  const { sets, shapes, site } = kit;
  const s = sets.shell.frame(x, site.height(x, z), z, yaw);
  s.part(shapes.box, '#8b9196', 0, 0.42, 0, 1.3, 0.84, 0.9);
  for (let k = 0; k < 4; k++) s.part(shapes.box, '#5c6267', 0, 0.2 + k * 0.17, 0.46, 1.1, 0.07, 0.04, 0.5);
  s.part(shapes.box, '#a4aaae', 0, 0.87, 0, 1.4, 0.06, 1);
};

interface Block {
  readonly x: number;
  readonly z: number;
  readonly wide: number;
  readonly deep: number;
  readonly top: number;
  readonly wall: string;
}

/** The windows of one front: a dark band for each floor, and somebody still at work behind some of the glass. */
const front = (kit: Kit, { x, z, wide, deep, top, wall }: Block, yaw: number, glass: string, lights: number, bright: number): void => {
  const { sets, rng } = kit;
  const across = Math.abs(Math.sin(yaw)) > 0.5;
  const half = (across ? deep : wide) / 2;
  const out = (across ? wide : deep) / 2;
  sets.shell.frame(x, 0, z, yaw);
  sets.glow.frame(x, 0, z, yaw);
  // Nobody up here sees the lower floors.
  for (let y = Math.max(-13, top - FLOOR * 13); y < top - 1.2; y += FLOOR) {
    sets.shell.quad(glass, [-half + 0.7, y - 1.7, out + 0.05, half - 0.7, y - 1.7, out + 0.05, half - 0.7, y, out + 0.05, -half + 0.7, y, out + 0.05]);
    // Piers between the windows, wide enough to be seen from here.
    for (let a = -half + 4.25; a < half - 2; a += 3.5) sets.shell.quad(wall, [a - 0.18, y - 1.7, out + 0.07, a + 0.18, y - 1.7, out + 0.07, a + 0.18, y, out + 0.07, a - 0.18, y, out + 0.07]);
    for (let a = -half + 0.8; a + 1.5 < half - 0.7; a += 1.75) {
      if (rng.next() > lights) continue;
      const color = new THREE.Color(rng.pick(['#ffbe6a', '#ffcf8c', '#ffab52', '#ffbe6a', '#c4d8ff'])).multiplyScalar(rng.range(0.45, 1.1) * bright);
      sets.glow.quad(color, [a, y - 1.6, out + 0.09, a + 1.55, y - 1.6, out + 0.09, a + 1.55, y - 0.1, out + 0.09, a, y - 0.1, out + 0.09]);
    }
  }
};

/** Blocks on a street grid round the car park: low ones next door, towers further off. */
const city = (kit: Kit): void => {
  const { site, sets, shapes, rng } = kit;
  const rect = site.track.venue;
  const [cx, cz] = [(rect.x0 + rect.x1) / 2, (rect.z0 + rect.z1) / 2];
  const lights = { night: 0.42, dusk: 0.24, morning: 0.05, noon: 0.02 }[site.time];
  const bright = site.time === 'night' ? 1.7 : 1;
  const dark = site.time === 'night' || site.time === 'dusk';
  const pitch = 18;
  let signs = 0;
  for (let i = -5; i <= 5; i++)
    for (let j = -5; j <= 5; j++) {
      const x = cx + i * pitch + rng.range(-1, 1);
      const z = cz + j * pitch + rng.range(-1, 1);
      const wide = rng.range(10.5, 14);
      const deep = rng.range(10.5, 14);
      const gapX = Math.abs(x - cx) - wide / 2 - (rect.x1 - rect.x0) / 2;
      const gapZ = Math.abs(z - cz) - deep / 2 - (rect.z1 - rect.z0) / 2;
      const gap = Math.max(gapX, gapZ);
      if (gap < 6 || gap > 66) continue;
      const near = gap < 16;
      const top = near ? rng.range(-9, 1.5) : rng.range(-5, 9) + (rng.next() < 0.34 ? rng.range(6, 20) : 0);
      const wall = rng.pick(['#8d8a86', '#a08873', '#7b8088', '#96725f', '#b3a894', '#6a7480', '#87796d']);
      const glass = rng.pick(['#27313b', '#2c3a45', '#1f2932']);
      sets.shell.frame(x, 0, z).part(shapes.box, wall, 0, (top - STREET) / 2, 0, wide, top + STREET, deep);
      const block: Block = { x, z, wide, deep, top, wall };
      if (Math.abs(x - cx) > wide / 2) front(kit, block, x > cx ? -Math.PI / 2 : Math.PI / 2, glass, lights, bright);
      if (Math.abs(z - cz) > deep / 2) front(kit, block, z > cz ? Math.PI : 0, glass, lights, bright);
      // What stands on roofs: a rim, plant rooms, tanks and masts.
      const s = sets.shell.frame(x, top, z);
      for (const side of [-1, 1]) {
        s.part(shapes.box, wall, 0, 0.25, side * (deep / 2 - 0.12), wide, 0.5, 0.24);
        s.part(shapes.box, wall, side * (wide / 2 - 0.12), 0.25, 0, 0.24, 0.5, deep);
      }
      s.part(shapes.box, '#7a7873', rng.range(-2.5, 2.5), 1.1, rng.range(-2.5, 2.5), rng.range(2.4, 4), 2.2, rng.range(2.4, 4));
      const extra = rng.next();
      if (extra < 0.3) {
        const tx = rng.range(-3, 3);
        for (const lx of [-0.7, 0.7]) for (const lz of [-0.7, 0.7]) s.link(shapes.box, '#4b4a48', tx + lx, 0, 3 + lz, tx + lx * 0.8, 1.8, 3 + lz * 0.8, 0.12);
        s.part(shapes.rod, '#80664f', tx, 2.9, 3, 1.15, 2.2, 1.15);
        s.part(shapes.cone, '#5a4a3d', tx, 4.35, 3, 1.3, 0.8, 1.3);
      } else if (extra < 0.5 && top > 4) {
        s.link(shapes.taper, '#8b8f94', 0, 0, 0, 0, 8, 0, 0.14);
        if (dark) sets.glow.frame(x, top, z).part(shapes.bead, new THREE.Color('#ff3b2a').multiplyScalar(5), 0, 8.1, 0, 0.16, 0.16, 0.16);
      }
      // A few of the neighbours let their fronts to advertisers.
      if (!near && gap < 40 && top > 5 && signs < 4 && rng.next() < 0.5) {
        const facing = Math.abs(x - cx) - (rect.x1 - rect.x0) / 2 > Math.abs(z - cz) - (rect.z1 - rect.z0) / 2;
        const nx = facing ? Math.sign(cx - x) : 0;
        const nz = facing ? 0 : Math.sign(cz - z);
        s.part(shapes.box, '#23272c', nx * (wide / 2 - 0.2), 1.9, nz * (deep / 2 - 0.2), facing ? 0.3 : 9.2, 2.5, facing ? 9.2 : 0.3);
        sign(sets.signs, bannerRect(sponsor(signs++ * 2 + 1)), x + nx * (wide / 2 + 0.02), top + 1.9, z + nz * (deep / 2 + 0.02), nx, nz, 8.8, 2.2);
      }
    }
};

/** The top deck of a car park on a race evening: bays, lamps and the stairhead, and the city all round it. */
export const rooftop = (kit: Kit, root: THREE.Object3D): VenueLife => {
  const { site, sets, shapes, rng } = kit;
  const rect = site.track.venue;
  const night = site.time === 'night';
  const lit = night || site.time === 'dusk';
  parapet(kit);
  city(kit);

  // Joints between the slabs of the deck run right under the track, sealed with bitumen.
  for (let x = rect.x0 + 4; x < rect.x1; x += 7.6) sets.paint.frame(x, 0.0025, 0).quad('#17181a', [0.022, 0, rect.z0, -0.022, 0, rect.z0, -0.022, 0, rect.z1, 0.022, 0, rect.z1]);
  for (let z = rect.z0 + 6.4; z < rect.z1; z += 9.4) sets.paint.frame(0, 0.0025, z).quad('#17181a', [rect.x1, 0, -0.022, rect.x0, 0, -0.022, rect.x0, 0, 0.022, rect.x1, 0, 0.022]);

  // The bays people park in on other days, in worn white, wherever the club has left the ground free.
  for (let x = rect.x0 + 1; x < rect.x1; x += 2.6)
    for (let z = rect.z0 + 0.5; z < rect.z1; z += 0.7) {
      const along = ((z - rect.z0) % 11) - 0.5;
      if (along > 4.6 || site.clearance(x, z) < 0.55 || !freeSpot(site, x, z, 0.45) || rng.next() < 0.08) continue;
      sets.paint.frame(x, site.height(x, z) + 0.003, z).quad('#b9b7ae', [0.05, 0, -0.34, -0.05, 0, -0.34, -0.05, 0, 0.34, 0.05, 0, 0.34]);
    }

  const taken = occupied(kit);
  const glow = new THREE.Color('#ffe6bd').multiplyScalar(night ? 7 : lit ? 4 : 0.9);
  deckLamps(site).forEach(({ x, z, aimX, aimZ }, i) => {
    taken.push([x, z, 0.5]);
    const yaw = Math.atan2(aimX - x, aimZ - z);
    sets.shell.frame(x, 0, z, yaw);
    sets.shell.part(shapes.box, '#c9a12e', 0, 0.4, 0, 0.42, 0.8, 0.42);
    sets.shell.link(shapes.taper, '#7f868d', 0, 0.4, 0, 0, LAMP, 0, 0.09);
    sets.shell.link(shapes.box, '#7f868d', 0, LAMP - 0.05, 0, 0, LAMP + 0.12, 1.1, 0.07);
    sets.shell.part(shapes.box, '#3b4046', 0, LAMP + 0.14, 1.25, 0.42, 0.1, 0.9);
    sets.glow.frame(x, 0, z, yaw).part(shapes.box, glow, 0, LAMP + 0.075, 1.25, 0.34, 0.03, 0.78);
    // Four real lamps model the cars; the rest is baked into the ground.
    if (!night || i % 3 === 1) return;
    const lamp = new THREE.PointLight('#ffe2b8', 70, 30, 1.8);
    lamp.position.set(x + Math.sin(yaw) * 1.25, LAMP - 0.1, z + Math.cos(yaw) * 1.25);
    root.add(lamp);
  });

  for (const [x, z] of spots(kit, rect, 1, 2.7, taken, 2.8, true)) stairhead(kit, x, z, Math.round(facingTrack(kit, x, z) / (Math.PI / 2)) * (Math.PI / 2), lit);
  for (const [x, z] of spots(kit, rect, 5, 0.9, taken, 0.9, true)) vent(kit, x, z, rng.pick([0, Math.PI / 2, Math.PI]));
  paddock(kit);
  loose(kit);
  crowd(kit, rect, 12, taken);
  dressing(kit, rect, false);
  for (const [x, z] of spots(kit, rect, 10, 0.3, taken)) trackCone(kit, x, site.height(x, z), z);
  return still;
};
