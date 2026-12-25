import * as THREE from 'three';
import { surfaceIndex } from '@/features/surfaces';
import { bannerRect, sign } from './atlas';
import type { Canopy } from './foliage';
import { outside } from './outskirts';
import type { Terrain, VenueLife } from './outskirts';
import { figure, randomLook } from './people';
import { flag, sponsor, trackCone } from './props';
import type { Kit } from './props';
import { crowd, dressing, loose, occupied, paddock, spots, treeLine } from './surroundings';

/** Metres of level ground round the club's rail, for the goals, the grandstand and the pylons. */
export const PITCH_ROUND = 15;
/** How far the goal lines lie behind the rail. */
const GOAL_LINE = 1.3;
const CHALK = '#d9dccf';
const LINE = 0.1;

type Height = (x: number, z: number) => number;

/** Chalk on the grass, in short pieces that follow the ground, left out where the track lies on it. */
const chalk = (kit: Kit, height: Height, points: readonly (readonly [number, number])[]): void => {
  const { site, sets } = kit;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1] as readonly [number, number];
    const [bx, bz] = points[i] as readonly [number, number];
    const length = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(length / 0.4));
    const nx = (-(bz - az) / length) * (LINE / 2);
    const nz = ((bx - ax) / length) * (LINE / 2);
    for (let k = 0; k < n; k++) {
      const [x0, z0, x1, z1] = [ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, ax + ((bx - ax) * (k + 1)) / n, az + ((bz - az) * (k + 1)) / n];
      if (site.clearance((x0 + x1) / 2, (z0 + z1) / 2) < 0.3) continue;
      const lift = 0.007;
      sets.paint.frame().quad(CHALK, [
        x0 - nx, height(x0 - nx, z0 - nz) + lift, z0 - nz,
        x0 + nx, height(x0 + nx, z0 + nz) + lift, z0 + nz,
        x1 + nx, height(x1 + nx, z1 + nz) + lift, z1 + nz,
        x1 - nx, height(x1 - nx, z1 - nz) + lift, z1 - nz,
      ]);
    }
  }
};

/** What is left of the hockey lines on the rolls of turf: every strip has its own piece, cut off at the joints. */
const oldLines = (kit: Kit): void => {
  const { site, sets, rng } = kit;
  const { core } = site;
  const turf = surfaceIndex('turf');
  const flat = { height: 0, normal: { x: 0, y: 1, z: 0 }, surface: 0 };
  // The joints of the ground's own texture. The straight with the start line has the club's own paint only.
  for (let z = Math.floor(core.z0 / 2) * 2 + 4.46; z < core.z1 + 2; z += 2)
    for (let x = core.x0 - 2 + rng.range(0, 5); x < core.x1 + 2; x += rng.range(7, 15)) {
      const lean = rng.next() < 0.6 ? rng.range(-0.15, 0.15) : rng.range(-3, 3);
      const color = rng.next() < 0.8 ? '#7f97b0' : '#8f8a58';
      const n = 14;
      const across = (0.0375 * Math.hypot(lean, 2)) / 2;
      for (let k = 0; k < n; k++) {
        const [a, b] = [k / n, (k + 1) / n];
        const [ax, az, bx, bz] = [x + lean * a, z + 2 * a, x + lean * b, z + 2 * b];
        if (site.clearance((ax + bx) / 2, (az + bz) / 2) > -0.16) continue;
        site.track.ground.sample((ax + bx) / 2, (az + bz) / 2, flat);
        // Never painted over timber or up a ramp.
        if (flat.surface !== turf || flat.normal.y < 0.995) continue;
        const y = (px: number, pz: number): number => site.height(px, pz) + 0.004;
        sets.paint.frame().quad(color, [
          ax - across, y(ax - across, az), az,
          bx - across, y(bx - across, bz), bz,
          bx + across, y(bx + across, bz), bz,
          ax + across, y(ax + across, az), az,
        ]);
      }
    }
};

const arc = (x: number, z: number, r: number, from: number, to: number): [number, number][] =>
  Array.from({ length: 33 }, (_, i) => {
    const a = from + ((to - from) * i) / 32;
    return [x + Math.cos(a) * r, z + Math.sin(a) * r];
  });

/** A goal that opens towards local +z, with a net of thin cord. */
const goal = (kit: Kit, x: number, y: number, z: number, yaw: number): void => {
  const { sets, shapes } = kit;
  const [half, tall, deep] = [2.5, 2, 1.1];
  const s = sets.gloss.frame(x, y, z, yaw);
  for (const side of [-half, half]) {
    s.link(shapes.rod, '#eceae2', side, 0, 0, side, tall, 0, 0.05);
    s.link(shapes.rod, '#9ba0a3', side, tall, 0, side, tall, -deep * 0.5, 0.02);
    s.link(shapes.rod, '#9ba0a3', side, tall, -deep * 0.5, side, 0, -deep, 0.02);
  }
  s.link(shapes.rod, '#eceae2', -half - 0.05, tall, 0, half + 0.05, tall, 0, 0.05);
  s.link(shapes.rod, '#9ba0a3', -half, 0.03, -deep, half, 0.03, -deep, 0.02);
  const cord = (ax: number, ay: number, az: number, bx: number, by: number, bz: number): void => {
    sets.shell.link(shapes.tube, '#c6c9c4', ax, ay, az, bx, by, bz, 0.007);
  };
  sets.shell.frame(x, y, z, yaw);
  for (let i = 1; i < 20; i++) {
    const at = -half + (i / 20) * half * 2;
    cord(at, tall, 0, at, tall, -deep * 0.5);
    cord(at, tall, -deep * 0.5, at, 0, -deep);
  }
  for (let i = 0; i < 8; i++) {
    const t = i / 8;
    const back = -deep * (0.5 + 0.5 * t);
    cord(-half, tall * (1 - t), back, half, tall * (1 - t), back);
    for (const side of [-half, half]) cord(side, tall * (1 - t), 0, side, tall * (1 - t), back);
  }
  for (const side of [-half, half]) cord(side, tall, -deep * 0.25, side, 0, -deep * 0.5);
};

const SEATS = ['#23508a', '#23508a', '#2a5b99', '#1e4678'] as const;

/** The main stand: six rows of seats under a cantilevered roof, with the club's supporters in them. Faces local +z. */
const grandstand = (kit: Kit, x: number, y: number, z: number, yaw: number, length: number, lit: boolean): void => {
  const { sets, shapes, spectators, rng } = kit;
  const [rows, deep, rise, foot] = [6, 0.86, 0.4, 0.9];
  const back = -rows * deep;
  const s = sets.shell.frame(x, y, z, yaw);
  s.part(shapes.box, '#8f3f2e', 0, foot / 2, 0.1, length, foot, 0.2);
  s.part(shapes.box, '#d8d4c8', 0, foot + 0.03, 0.12, length + 0.1, 0.07, 0.3);
  for (let row = 0; row < rows; row++) {
    const top = foot + row * rise;
    s.part(shapes.box, row % 2 ? '#9a978f' : '#a3a098', 0, top / 2, -(row + 0.5) * deep, length, top, deep);
  }
  // Seats in blocks between the gangways; some are taken.
  const pitch = 0.56;
  const seats = Math.floor(length / pitch);
  const gangway = (i: number): boolean => i % 17 === 8;
  for (let row = 0; row < rows; row++) {
    const top = foot + row * rise;
    const at = -(row + 0.62) * deep;
    for (let i = 0; i < seats; i++) {
      const sx = (i - (seats - 1) / 2) * pitch;
      s.frame(x, y, z, yaw);
      if (gangway(i)) {
        s.part(shapes.box, '#c9b24a', sx, top + 0.006, -(row + 0.05) * deep, 0.5, 0.012, 0.06);
        continue;
      }
      const color = SEATS[(i * 7 + row * 3) % SEATS.length] ?? SEATS[0];
      s.part(shapes.box, color, sx, top + 0.42, at, 0.44, 0.05, 0.4);
      s.part(shapes.box, color, sx, top + 0.64, at - 0.2, 0.44, 0.38, 0.05, -0.12);
      // Fuller towards the middle, where the view is.
      if (rng.next() > 0.3 * (1 - Math.abs(sx) / length) + (row > 1 ? 0.03 : -0.05)) continue;
      const wx = x + Math.cos(yaw) * sx + Math.sin(yaw) * at;
      const wz = z - Math.sin(yaw) * sx + Math.cos(yaw) * at;
      spectators.add(wx, y + top - 0.06, wz, yaw + rng.range(-0.25, 0.25), randomLook(rng), true, rng.range(0.92, 1.04), rng.next());
    }
  }
  // Back wall of brick and boarding, side screens, and the roof on its posts.
  const top = foot + rows * rise + 2.5;
  s.frame(x, y, z, yaw);
  s.part(shapes.box, '#8f3f2e', 0, 1.7, back - 0.1, length, 3.4, 0.2);
  s.part(shapes.box, '#e2ddd0', 0, 3.4 + (top - 3.4) / 2, back - 0.1, length, top - 3.4, 0.14);
  for (const side of [-1, 1]) {
    s.part(shapes.box, '#8f3f2e', side * (length / 2 + 0.1), 1.7, back / 2, 0.2, 3.4, -back);
    s.part(shapes.box, '#ccd6d8', side * (length / 2 + 0.1), 3.4 + (top - 3.4) / 2, back * 0.72, 0.06, top - 3.4, -back * 0.55);
  }
  const front = 1.3;
  const pieces = Math.round(length / 5);
  s.part(shapes.box, '#5d6469', 0, top + 0.28, (front + back) / 2, length + 0.8, 0.12, front - back + 0.5, -0.07);
  for (let i = 0; i <= pieces; i++) {
    const px = ((i / pieces) * 2 - 1) * (length / 2 - 0.15);
    s.link(shapes.box, '#38506e', px, top + 0.05, back, px, top + 0.42, front, 0.1, 0.2);
    s.link(shapes.box, '#38506e', px, foot + rise * 3, -3.3 * deep, px, top + 0.2, -3.3 * deep, 0.09);
    s.link(shapes.box, '#38506e', px, top - 1.3, -3.3 * deep, px, top + 0.25, -0.6, 0.06);
  }
  s.part(shapes.box, '#23508a', 0, top + 0.5, front + 0.2, length + 0.9, 0.62, 0.08);
  s.part(shapes.box, '#e9e6dc', 0, top + 0.2, front + 0.2, length + 0.9, 0.06, 0.12);
  const nx = Math.sin(yaw);
  const nz = Math.cos(yaw);
  const board = (id: Parameters<typeof bannerRect>[0], sx: number, wide: number): void =>
    sign(sets.signs, bannerRect(id), x + Math.cos(yaw) * sx + nx * (front + 0.26), y + top + 0.5, z - Math.sin(yaw) * sx + nz * (front + 0.26), nx, nz, wide, 0.52);
  board('venue', 0, 4.4);
  board(sponsor(1), -length * 0.3, 2.2);
  board(sponsor(4), length * 0.3, 2.2);
  sets.glow.frame(x, y, z, yaw);
  for (let i = 0; i < pieces; i++) sets.glow.part(shapes.box, new THREE.Color('#ffe9c4').multiplyScalar(lit ? 3 : 0.8), ((i + 0.5) / pieces - 0.5) * length, top + 0.12, -1.6, 1.1, 0.05, 0.12);
  // A rail in front of the first row.
  for (let i = 0; i <= pieces * 2; i++) {
    const px = ((i / (pieces * 2)) * 2 - 1) * (length / 2 - 0.1);
    sets.metal.frame(x, y, z, yaw).link(shapes.rod, '#d5d7d4', px, foot, 0.12, px, foot + 0.75, 0.12, 0.02);
  }
  sets.metal.link(shapes.rod, '#d5d7d4', -length / 2 + 0.1, foot + 0.75, 0.12, length / 2 - 0.1, foot + 0.75, 0.12, 0.024);
};

/** A lattice pylon with a bank of lamps that looks along local +z. */
const pylon = (kit: Kit, x: number, y: number, z: number, yaw: number, lit: boolean): void => {
  const { sets, shapes } = kit;
  const s = sets.shell.frame(x, y, z, yaw);
  const tall = 13;
  const wide = (h: number): number => 0.75 - (h / tall) * 0.45;
  const steel = '#747b80';
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.link(shapes.box, steel, sx * wide(0), 0, sz * wide(0), sx * wide(tall), tall, sz * wide(tall), 0.07);
  for (let k = 0; k < 8; k++) {
    const [a, b] = [(k / 8) * tall, ((k + 1) / 8) * tall];
    const turn = k % 2 ? 1 : -1;
    for (const side of [-1, 1]) {
      s.link(shapes.box, steel, -turn * wide(a), a, side * wide(a), turn * wide(b), b, side * wide(b), 0.04);
      s.link(shapes.box, steel, side * wide(a), a, turn * wide(a), side * wide(b), b, -turn * wide(b), 0.04);
    }
  }
  s.part(shapes.box, '#3f4549', 0, tall + 0.9, 0.3, 3.2, 2, 0.12, 0.25);
  sets.glow.frame(x, y, z, yaw);
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 5; i++)
      sets.glow.part(shapes.box, new THREE.Color('#fff0d2').multiplyScalar(lit ? 5 : 0.75), (i - 2) * 0.6, tall + 0.3 + row * 0.6, 0.24 + row * 0.15, 0.42, 0.42, 0.06, 0.25);
};

/** A dugout: a bench under a curved shelter, as at every village ground. Faces local +z. */
const dugout = (kit: Kit, x: number, y: number, z: number, yaw: number): void => {
  const { sets, shapes, rng } = kit;
  const s = sets.gloss.frame(x, y, z, yaw);
  const steps = 6;
  for (let i = 0; i < steps; i++) {
    const [a, b] = [(i / steps) * 1.75, ((i + 1) / steps) * 1.75];
    const point = (t: number): [number, number] => [1.05 + Math.sin(t) * 0.8, -0.75 + (1 - Math.cos(t)) * 0.8];
    const [ay, az] = point(a);
    const [by, bz] = point(b);
    s.link(shapes.box, '#ccd9dc', 0, ay, az, 0, by, bz, 3.6, 0.03);
  }
  s.part(shapes.box, '#23508a', 0, 0.55, -0.75, 3.6, 1.1, 0.05);
  for (const side of [-1.8, 1.8]) s.part(shapes.box, '#23508a', side, 0.8, -0.35, 0.05, 1.6, 0.8);
  sets.matte.frame(x, y, z, yaw).part(shapes.box, '#8a6a42', 0, 0.45, -0.4, 3.4, 0.05, 0.36);
  for (const at of [-1.1, -0.4, 0.8]) figure(sets.matte, shapes, x + Math.cos(yaw) * at - Math.sin(yaw) * 0.35, y - 0.06, z - Math.sin(yaw) * at - Math.cos(yaw) * 0.35, yaw + rng.range(-0.2, 0.2), randomLook(rng), 'sit');
};

export const footballGround = (kit: Kit, canopy: Canopy, terrain: Terrain): VenueLife => {
  const { site, sets, shapes, rng } = kit;
  const rect = site.track.venue;
  const lit = site.time === 'dusk' || site.time === 'night';
  const height: Height = (x, z) => outside(site, terrain, x, z);
  const [x0, x1] = [rect.x0 - GOAL_LINE, rect.x1 + GOAL_LINE];
  const [z0, z1] = [rect.z0 + 1.6, rect.z1 - 1];
  const mx = (x0 + x1) / 2;
  const mz = (z0 + z1) / 2;

  // The pitch as it was marked out for the last match.
  chalk(kit, height, [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]]);
  chalk(kit, height, [[mx, z0], [mx, z1]]);
  chalk(kit, height, arc(mx, mz, 5, 0, Math.PI * 2));
  for (const [x, inward] of [[x0, 1], [x1, -1]] as const) {
    chalk(kit, height, [[x, mz - 9], [x + inward * 8, mz - 9], [x + inward * 8, mz + 9], [x, mz + 9]]);
    chalk(kit, height, [[x, mz - 4.5], [x + inward * 3, mz - 4.5], [x + inward * 3, mz + 4.5], [x, mz + 4.5]]);
    chalk(kit, height, arc(x + inward * 6, mz, 3.6, inward > 0 ? -0.98 : Math.PI - 0.98, inward > 0 ? 0.98 : Math.PI + 0.98));
    for (const z of [z0, z1]) flag(kit, x, height(x, z), z, '#e8c13a');
    goal(kit, x, height(x, mz), mz, inward > 0 ? Math.PI / 2 : -Math.PI / 2);
  }

  oldLines(kit);

  // A white tubular rail round the ground, as spectators lean on.
  const corners = [[rect.x0, rect.z0], [rect.x1, rect.z0], [rect.x1, rect.z1], [rect.x0, rect.z1], [rect.x0, rect.z0]] as const;
  for (let c = 0; c < 4; c++) {
    const [ax, az] = corners[c] as readonly [number, number];
    const [bx, bz] = corners[c + 1] as readonly [number, number];
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2.2);
    for (let i = 0; i < n; i++) {
      const [px, pz, qx, qz] = [ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, ax + ((bx - ax) * (i + 1)) / n, az + ((bz - az) * (i + 1)) / n];
      const [py, qy] = [height(px, pz), height(qx, qz)];
      sets.gloss.frame().link(shapes.rod, '#e6e4db', px, py, pz, px, py + 0.98, pz, 0.03);
      for (const up of [0.5, 0.96]) sets.gloss.link(shapes.rod, '#e6e4db', px, py + up, pz, qx, qy + up, qz, 0.026);
    }
  }

  const sz = rect.z1 + 3.2;
  grandstand(kit, mx, height(mx, sz), sz, Math.PI, 34, lit);
  for (const side of [-1, 1]) {
    const x = mx + side * 22;
    dugout(kit, x, height(x, rect.z1 + 1.6), rect.z1 + 1.6, Math.PI);
  }
  for (const [x, z] of [[x0 - 5, rect.z0 - 3], [x1 + 5, rect.z0 - 3], [x0 - 5, rect.z1 + 5], [x1 + 5, rect.z1 + 5]] as const)
    pylon(kit, x, height(x, z), z, Math.atan2(mx - x, mz - z), lit);

  const taken = occupied(kit);
  paddock(kit);
  loose(kit);
  crowd(kit, rect, 10, taken);
  dressing(kit, rect, false);
  for (const [x, z] of spots(kit, rect, 8, 0.3, taken)) trackCone(kit, x, site.height(x, z), z);
  // Match balls nobody has put away.
  for (const [x, z] of spots(kit, rect, 5, 0.2, taken)) {
    sets.gloss.frame(x, site.height(x, z) + 0.11, z, rng.range(0, 6)).part(shapes.ball, '#eeece4', 0, 0, 0, 0.11, 0.11, 0.11);
    for (const [dx, dy, dz] of [[0, 1, 0], [0.9, 0.4, 0], [-0.45, 0.4, 0.78], [-0.45, 0.4, -0.78]] as const) sets.gloss.part(shapes.bead, '#22262b', dx * 0.088, dy * 0.088, dz * 0.088, 0.034, 0.034, 0.034);
  }
  treeLine(kit, canopy, { x0: rect.x0 - 5, x1: rect.x1 + 5, z0: rect.z0 - 4, z1: rect.z1 + 7 }, 34, '#86a05a', height, (x, z) => z < sz - 1 || Math.abs(x - mx) > 20 || z > sz + 8);
  return { update: () => undefined, dispose: () => undefined };
};
