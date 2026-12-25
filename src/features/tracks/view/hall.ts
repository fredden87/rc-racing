import * as THREE from 'three';
import { bannerRect, sign } from './atlas';
import { freeSpot } from './kit';
import type { Site } from './kit';
import { still } from './outskirts';
import type { VenueLife } from './outskirts';
import { chair, figure, randomLook } from './people';
import { BRIGHT, pitTable, sponsor } from './props';
import type { Kit } from './props';
import { crowd, facingTrack, loose, occupied, spots } from './surroundings';
import { groundsAround, SEATS_IN } from '../venue';

/** Rows of lamps under the hall roof. */
export const hallLamps = (site: Site): { x: number; z: number }[] => {
  const { core } = site;
  const out: { x: number; z: number }[] = [];
  for (let x = core.x0 + 1.5; x <= core.x1; x += 5.4) for (let z = core.z0 + 1; z <= core.z1; z += 5.6) out.push({ x, z });
  return out;
};

/** A sports hall with its court lines, trusses and bleachers. */
export const hall = (kit: Kit, night: boolean): VenueLife => {
  const { site, sets, shapes, rng } = kit;
  const rect = site.track.venue;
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
  const court = groundsAround(site.core, site.track.def.stand, 3.2);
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
    const z = rect.z1 - SEATS_IN + tier * 0.55;
    const y = 0.35 + tier * 0.42;
    sets.matte.frame();
    sets.matte.part(shapes.box, '#8c6a41', mx, y, z, w * 0.7, 0.07, 0.4);
    sets.matte.part(shapes.box, '#39404c', mx, y / 2, z + 0.18, w * 0.7, y, 0.06);
    for (let x = mx - w * 0.33; x < mx + w * 0.33; x += 0.72) {
      if (rng.next() < 0.55 || !freeSpot(site, x, z, 0.4)) continue;
      kit.spectators.add(x, y - 0.46, z, Math.PI, randomLook(rng), true, rng.range(0.93, 1.02), rng.next());
    }
  }
  const taken = occupied(kit);
  loose(kit);
  const floor = groundsAround(site.core, site.track.def.stand, 4.1);
  for (const [x, z] of spots(kit, floor, 8, 0.95, taken, 1.3)) pitTable(kit, x, site.height(x, z), z, Math.round(facingTrack(kit, x, z) / (Math.PI / 2)) * (Math.PI / 2));
  for (const [x, z] of spots(kit, floor, 10, 0.5, taken, 1.35)) {
    const yaw = facingTrack(kit, x, z);
    chair(sets.matte, shapes, x, site.height(x, z), z, yaw, rng.pick(BRIGHT));
    if (rng.next() < 0.7) figure(sets.matte, shapes, x, site.height(x, z), z, yaw, randomLook(rng), 'sit');
  }
  crowd(kit, floor, 5, taken);
  return still;
};
