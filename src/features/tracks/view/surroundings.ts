import * as THREE from 'three';
import { createRng, noise2 } from '@/shared';
import { IN_SIGHT } from '../sight';
import type { Rect } from '../types';
import { HEDGE_DEEP } from '../venue';
import { freeSpot, linePoint, projection } from './kit';
import { chair, figure, randomLook } from './people';
import type { Kit } from './props';
import { bannerStand, BRIGHT, crate, flag, hayBale, pitTable, sponsor, tent, tyreStack } from './props';
import { tree } from './foliage';
import type { Canopy, TreeKind } from './foliage';

/** Yaw that turns something at x, z to look at the nearest part of the track. */
export const facingTrack = (kit: Kit, x: number, z: number): number => {
  const probe = projection();
  const at = linePoint();
  kit.site.track.center.project(x, z, probe);
  kit.site.track.center.at(probe.s, at);
  return Math.atan2(at.x - x, at.z - z);
};

/**
 * Random free spots inside a rectangle that keep their distance from each other.
 * `outside` keeps them out of the infield, where only marshals stand. What is `tall` metres high never stands between
 * the drivers and the track.
 */
export const spots = (kit: Kit, rect: Rect, count: number, radius: number, taken: [number, number, number][], tall = 0, outside = false): [number, number][] => {
  const out: [number, number][] = [];
  const { rng, site } = kit;
  const at = projection();
  for (let tries = 0; tries < count * 80 && out.length < count; tries++) {
    const x = rng.range(rect.x0 + radius, rect.x1 - radius);
    const z = rng.range(rect.z0 + radius, rect.z1 - radius);
    if (taken.some(([px, pz, r]) => Math.hypot(x - px, z - pz) < r + radius)) continue;
    if (!freeSpot(site, x, z, radius)) continue;
    if (tall > 0 && site.hides(x, z, radius, tall) > IN_SIGHT) continue;
    // Laps run clockwise, so the infield is always on the right.
    if (outside && site.track.center.project(x, z, at).offset < 0) continue;
    taken.push([x, z, radius]);
    out.push([x, z]);
  }
  return out;
};

/** Onlookers in twos and threes, standing well back from the edging and watching the racing. */
export const crowd = (kit: Kit, rect: Rect, groups: number, taken: [number, number, number][]): void => {
  const { site, spectators, rng } = kit;
  for (const [x, z] of spots(kit, rect, groups, 1.3, taken, 1.75, true)) {
    const yaw = facingTrack(kit, x, z);
    const size = rng.int(1, 3);
    for (let i = 0; i < size; i++) {
      const px = x + (i - (size - 1) / 2) * 0.62 * Math.cos(yaw) + rng.range(-0.15, 0.15);
      const pz = z - (i - (size - 1) / 2) * 0.62 * Math.sin(yaw) + rng.range(-0.15, 0.15);
      const child = rng.next() < 0.15;
      spectators.add(px, site.height(px, pz), pz, yaw + rng.range(-0.5, 0.5), randomLook(rng), false, child ? 0.68 : rng.range(0.92, 1.04), rng.next());
    }
  }
};

/** Ground that is spoken for before anything else is put down: the club's own things. */
export const occupied = (kit: Kit): [number, number, number][] => kit.site.track.furniture.map((f) => [f.x, f.z, f.room]);

/** Pit shelters with a table, chairs and somebody working under them. */
export const paddock = (kit: Kit): void => {
  const { site, sets, shapes, rng } = kit;
  site.track.furniture.filter((f) => f.kind === 'tent').forEach(({ x, z, yaw }, i) => {
    const y = site.height(x, z);
    tent(kit, x, y, z, yaw, BRIGHT[i % BRIGHT.length] ?? '#f26a1b', sponsor(i + 1));
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    pitTable(kit, x + fx * 0.6, y, z + fz * 0.6, yaw);
    const cx = x - fx * 0.15 + fz * 0.3;
    const cz = z - fz * 0.15 - fx * 0.3;
    chair(sets.matte, shapes, cx, y, cz, yaw, rng.pick(BRIGHT));
    figure(sets.matte, shapes, cx, y, cz, yaw, randomLook(rng), 'sit');
    if (rng.next() < 0.6) figure(sets.matte, shapes, x - fz * 0.9, y, z + fx * 0.9, yaw + rng.range(-1, 1), randomLook(rng), 'stand');
  });
};

/** Bales, tyres and crates, where the track has them. */
export const loose = (kit: Kit): void => {
  const { site, rng } = kit;
  for (const { kind, x, z, yaw, size } of site.track.furniture) {
    if (kind === 'bale') hayBale(kit, x, site.height(x, z), z, yaw);
    else if (kind === 'tyres') tyreStack(kit, x, site.height(x, z), z, size, rng.pick(BRIGHT));
    else if (kind === 'crate') crate(kit, x, site.height(x, z), z, yaw, size);
  }
};

/** Pennants and printed banners along the fence line. */
export const dressing = (kit: Kit, rect: Rect, flags: boolean): void => {
  const { site } = kit;
  const sides = [
    { ax: rect.x0, az: rect.z0, bx: rect.x1, bz: rect.z0, nx: 0, nz: 1 },
    { ax: rect.x1, az: rect.z0, bx: rect.x1, bz: rect.z1, nx: -1, nz: 0 },
    { ax: rect.x1, az: rect.z1, bx: rect.x0, bz: rect.z1, nx: 0, nz: -1 },
    { ax: rect.x0, az: rect.z1, bx: rect.x0, bz: rect.z0, nx: 1, nz: 0 },
  ];
  let n = 0;
  for (const side of sides) {
    const length = Math.hypot(side.bx - side.ax, side.bz - side.az);
    const steps = Math.floor(length / 4.4);
    for (let i = 0; i < steps; i++, n++) {
      const t = (i + 0.5) / steps;
      const x = side.ax + (side.bx - side.ax) * t + side.nx * 0.55;
      const z = side.az + (side.bz - side.az) * t + side.nz * 0.55;
      if (!freeSpot(site, x, z, 1.4)) continue;
      if (flags && n % 2 === 1) flag(kit, x, site.height(x, z), z, BRIGHT[n % BRIGHT.length] ?? '#f26a1b');
      else bannerStand(kit, x, site.height(x, z), z, side.nx, side.nz, sponsor(n / 2), 2.3, 0.3);
    }
  }
};

/** A ring of trees beyond the fence, nearer ones as real trees, far ones as soft masses on the horizon. */
export const treeLine = (
  kit: Kit,
  canopy: Canopy,
  rect: Rect,
  near: number,
  tint: string,
  height: (x: number, z: number) => number,
  allowed: (x: number, z: number) => boolean,
  kinds: readonly TreeKind[] = ['broad', 'broad', 'birch', 'broad', 'poplar'],
): void => {
  const { sets, shapes, site } = kit;
  const rng = createRng(site.track.def.seed * 17 + 3);
  const cx = (rect.x0 + rect.x1) / 2;
  const cz = (rect.z0 + rect.z1) / 2;
  const hx = (rect.x1 - rect.x0) / 2;
  const hz = (rect.z1 - rect.z0) / 2;
  for (let i = 0; i < near; i++) {
    const a = ((i + rng.range(0.1, 0.9)) / near) * Math.PI * 2;
    // Walk out to the rectangle's edge in this direction, then a few metres more.
    const reach = Math.min(hx / Math.max(1e-3, Math.abs(Math.cos(a))), hz / Math.max(1e-3, Math.abs(Math.sin(a)))) + rng.range(2.5, 9);
    const x = cx + Math.cos(a) * reach;
    const z = cz + Math.sin(a) * reach;
    if (!allowed(x, z) || site.clearance(x, z) < 3) continue;
    // Kinds stand in groups, as they seed themselves or are planted in rows.
    const kind = kinds[Math.floor((noise2(a * 1.6, 3, site.track.def.seed) * 0.5 + 0.5) * kinds.length * 0.999)] ?? 'broad';
    tree(sets.matte, shapes, canopy, rng, kind, x, height(x, z), z, rng.range(3.5, 7) * (kind === 'poplar' ? 1.35 : kind === 'bush' ? 0.3 : 1), tint);
    // Something grows in the shade below them.
    const bx = x + rng.range(-2, 2);
    const bz = z + rng.range(-2, 2);
    if (i % 2 === 0 && allowed(bx, bz) && site.clearance(bx, bz) > 3) tree(sets.matte, shapes, canopy, rng, 'bush', bx, height(bx, bz), bz, rng.range(0.6, 1.1), tint);
  }
  const far = Math.hypot(hx, hz);
  const greens = ['#26391f', '#31462a', '#3d5030', '#2c3d2c'];
  for (let i = 0; i < 150; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = far + rng.range(12, 42) + noise2(a * 3, 0, 7) * 6;
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    if (!allowed(x, z)) continue;
    const h = rng.range(2, 5);
    const green = rng.pick(greens);
    // Shaded leaves inside, lit ones around them: no outline a stone could have.
    const wide = h * rng.range(0.42, 0.56);
    const y = height(x, z) + h * 0.42;
    canopy.crown(x, y, z, wide * 0.6, h * 0.36, wide * 0.6, 16, green, 2.4);
    canopy.crown(x, y, z, wide, h * 0.5, wide, 34, `#${new THREE.Color(green).multiplyScalar(2.1).getHexString()}`, 1.6);
  }
};

/** A clipped hedge between two points, leafy on top and on the side of the track. */
export const hedge = (kit: Kit, canopy: Canopy, ax: number, az: number, bx: number, bz: number, height: number): void => {
  const { sets, shapes, site, rng } = kit;
  const length = Math.hypot(bx - ax, bz - az);
  const n = Math.ceil(length / 0.7);
  const yaw = Math.atan2(bx - ax, bz - az);
  const { core } = site;
  // The normal on the left of the line, or the other one if the track lies there.
  const left = Math.cos(yaw) * ((core.x0 + core.x1) / 2 - ax) - Math.sin(yaw) * ((core.z0 + core.z1) / 2 - az) > 0;
  const face = yaw + (left ? Math.PI / 2 : -Math.PI / 2);
  const piece = length / n;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const x = ax + (bx - ax) * t;
    const z = az + (bz - az) * t;
    if (!freeSpot(site, x, z, 0.8)) continue;
    const y = site.height(x, z);
    sets.matte.frame(x, y, z, yaw);
    sets.matte.part(shapes.box, '#2b421f', 0, height * 0.47, 0, HEDGE_DEEP * 2 - 0.06, height * 0.94, piece + 0.02);
    // No two plants grow alike, however straight the shears.
    const tall = height * rng.range(0.93, 1.03);
    const green = rng.pick(['#5f8540', '#58803c', '#688a45']);
    canopy.clipped(x + Math.sin(face) * HEDGE_DEEP, y + tall / 2, z + Math.cos(face) * HEDGE_DEEP, face, piece * 1.1, tall, false, Math.ceil(56 * tall), green);
    canopy.clipped(x, y + tall, z, face, piece * 1.1, HEDGE_DEEP * 2, true, 18, green);
  }
};

/** A timber fence of posts and two rails. */
export const postAndRail = (kit: Kit, rect: Rect, color: string): void => {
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
