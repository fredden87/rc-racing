import type { Rng } from '@/shared';
import { PODIUM, PODIUM_STEPS, TYRE } from '../furniture';
import type { BannerId } from './atlas';
import { bannerRect, plateRect, sign } from './atlas';
import type { Cloth } from './cloth';
import type { Sets, Shapes, Site } from './kit';
import type { Spectators } from './spectators';

export const BRIGHT = ['#f26a1b', '#2d6fb0', '#e8c13a', '#c8352c', '#2f8f5b', '#e8e4da'] as const;
const SPONSORS: readonly BannerId[] = ['tenths', 'kilowatt', 'parrot', 'mudlark', 'hobbies', 'orchard', 'slidewell', 'owl', 'venue'];

export const sponsor = (i: number): BannerId => SPONSORS[((i % SPONSORS.length) + SPONSORS.length) % SPONSORS.length] ?? 'tenths';

/** A tent peg, a pit table or a mast: everything the venues put together. */
export interface Kit {
  readonly site: Site;
  readonly sets: Sets;
  readonly shapes: Shapes;
  readonly cloth: Cloth;
  readonly spectators: Spectators;
  readonly rng: Rng;
}

/** A spare tyre on its wheel, standing on its tread. */
const spareWheel = (k: Kit, x: number, y: number, z: number, turn: number): void => {
  const { sets, shapes } = k;
  sets.matte.part(shapes.wheel, '#141414', x, y + 0.043, z, 0.043, 0.034, 0.043, Math.PI / 2, turn);
  sets.gloss.part(shapes.wheel, '#ecebe4', x, y + 0.043, z, 0.024, 0.037, 0.024, Math.PI / 2, turn);
};

/** A painted body shell waiting on the table. */
const spareBody = (k: Kit, x: number, y: number, z: number, turn: number, color: string): void => {
  const { sets, shapes, rng } = k;
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  sets.gloss.part(shapes.dome, color, x, y, z, 0.085, 0.06, 0.19, 0, turn);
  sets.gloss.part(shapes.dome, color, x - s * 0.02, y + 0.035, z - c * 0.02, 0.055, 0.052, 0.085, 0, turn);
  sets.gloss.part(shapes.dome, '#14181f', x + s * 0.028, y + 0.038, z + c * 0.028, 0.04, 0.043, 0.04, 0, turn);
  sets.gloss.part(shapes.box, rng.pick(BRIGHT), x - s * 0.17, y + 0.085, z - c * 0.17, 0.17, 0.008, 0.055, 0.2, turn);
};

/** A pit table with tools, charger, packs, fuel, tyres and a spare shell; a starter box beside it. */
export const pitTable = (k: Kit, x: number, y: number, z: number, yaw: number): void => {
  const { sets, shapes, rng } = k;
  const top = 0.76;
  for (const b of [sets.matte, sets.gloss, sets.metal, sets.glow]) b.frame(x, y, z, yaw);
  sets.matte.part(shapes.box, rng.pick(['#8a6a45', '#6f747b', '#2f3a4a']), 0, top - 0.02, 0, 1.3, 0.035, 0.62);
  sets.matte.part(shapes.box, '#2d5f8f', 0, top + 0.001, 0, 0.9, 0.004, 0.46);
  for (const sx of [-0.6, 0.6]) for (const sz of [-0.26, 0.26]) sets.metal.link(shapes.rod, '#9ba0a6', sx, 0, sz, sx * 0.96, top - 0.03, sz, 0.018);
  // Tool box with an open lid.
  sets.gloss.part(shapes.box, rng.pick(['#b32c22', '#1f5fa3', '#e07b1c']), -0.45, top + 0.07, -0.08, 0.34, 0.12, 0.17);
  sets.gloss.part(shapes.box, '#1c1d20', -0.45, top + 0.2, -0.19, 0.34, 0.13, 0.015, -0.35);
  for (let i = 0; i < 5; i++) {
    const tx = -0.2 + i * 0.045;
    sets.gloss.part(shapes.rod, rng.pick(BRIGHT), tx, top + 0.013, 0.2, 0.011, 0.06, 0.011, Math.PI / 2);
    sets.metal.part(shapes.rod, '#c8ccd1', tx, top + 0.013, 0.12, 0.004, 0.11, 0.004, Math.PI / 2);
  }
  for (let i = 0; i < 4; i++) spareWheel(k, 0.33 + i * 0.075, top, -0.2, rng.range(-0.3, 0.3));
  spareBody(k, 0.03, top + 0.012, -0.05, rng.range(-0.8, 0.8), rng.pick(BRIGHT));
  // Charger, its screen and a pack on the lead.
  sets.gloss.part(shapes.box, '#2a2d33', 0.42, top + 0.04, 0.1, 0.17, 0.075, 0.13);
  sets.glow.part(shapes.box, '#57c7e8', 0.42, top + 0.052, 0.167, 0.09, 0.03, 0.004);
  sets.gloss.part(shapes.box, '#1e63b8', 0.22, top + 0.025, 0.14, 0.14, 0.045, 0.048, 0, 0.3);
  sets.matte.link(shapes.tube, '#c02020', 0.27, top + 0.045, 0.14, 0.36, top + 0.03, 0.15, 0.005);
  sets.matte.link(shapes.tube, '#111111', 0.27, top + 0.04, 0.12, 0.36, top + 0.02, 0.11, 0.005);
  // Fuel bottle with its filling spout.
  sets.gloss.part(shapes.rod, '#e9e4d2', 0.55, top + 0.09, 0.12, 0.045, 0.18, 0.045);
  sets.gloss.part(shapes.rod, '#c8261c', 0.55, top + 0.195, 0.12, 0.022, 0.035, 0.022);
  sets.metal.link(shapes.rod, '#b9bec4', 0.55, top + 0.21, 0.12, 0.5, top + 0.29, 0.12, 0.006);
  // Starter box on the ground.
  sets.gloss.part(shapes.box, '#1d1f23', 0.95, 0.08, 0.05, 0.22, 0.16, 0.3);
  sets.matte.part(shapes.wheel, '#2c2c2c', 0.95, 0.15, 0.08, 0.05, 0.035, 0.05, 0, 0, Math.PI / 2);
  sets.metal.part(shapes.box, '#aab0b6', 0.95, 0.165, -0.02, 0.18, 0.012, 0.16);
};

/** A pop-up pit shelter. */
export const tent = (k: Kit, x: number, y: number, z: number, yaw: number, color: string, banner: BannerId): void => {
  const { sets, shapes } = k;
  const h = 2.15;
  const w = 1.5;
  sets.metal.frame(x, y, z, yaw);
  sets.matte.frame(x, y, z, yaw);
  for (const sx of [-w, w]) for (const sz of [-w, w]) sets.metal.link(shapes.rod, '#b7bcc2', sx, 0, sz, sx, h, sz, 0.025);
  const corners: readonly (readonly [number, number])[] = [[-w, w], [w, w], [w, -w], [-w, -w]];
  for (let i = 0; i < 4; i++) {
    const [ax, az] = corners[i] as readonly [number, number];
    const [bx, bz] = corners[(i + 1) % 4] as readonly [number, number];
    sets.matte.triangle(color, [ax, h, az, bx, h, bz, 0, h + 0.75, 0]);
    sets.matte.triangle('#77736a', [bx, h, bz, ax, h, az, 0, h + 0.75, 0]);
    sets.matte.quad(color, [ax, h - 0.2, az, bx, h - 0.2, bz, bx, h, bz, ax, h, az]);
    sets.matte.quad('#77736a', [bx, h - 0.2, bz, ax, h - 0.2, az, ax, h, az, bx, h, bz]);
  }
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  sign(sets.signs, bannerRect(banner), x + fx * (w + 0.012), y + h - 0.1, z + fz * (w + 0.012), fx, fz, 1.5, 0.19);
};

export const trackCone = (k: Kit, x: number, y: number, z: number): void => {
  const { sets, shapes } = k;
  sets.gloss.frame(x, y, z);
  sets.gloss.part(shapes.box, '#1d1d1f', 0, 0.008, 0, 0.15, 0.016, 0.15);
  sets.gloss.part(shapes.dot, '#f2641a', 0, 0.12, 0, 0.055, 0.22, 0.055);
  sets.gloss.part(shapes.tube, '#f4f1e8', 0, 0.125, 0, 0.037, 0.045, 0.037);
};

export const hayBale = (k: Kit, x: number, y: number, z: number, yaw: number): void => {
  const { sets, shapes, rng } = k;
  const [wide, tall, deep] = [0.93, 0.39, 0.44];
  sets.straw.frame(x, y, z, yaw);
  // Pressed in wads: each stands out a little more or less than the one beside it.
  const wads = 6;
  for (let i = 0; i < wads; i++) {
    const grow = rng.range(0.965, 1.01);
    sets.straw.part(shapes.box, rng.pick(['#e6c987', '#dcbd78', '#f0d79c', '#d6b46c']), ((i + 0.5) / wads - 0.5) * wide, (tall * grow) / 2, 0, wide / wads + 0.004, tall * grow, deep * grow, 0, 0, rng.range(-0.02, 0.02));
  }
  // Stalks that stick out of the top.
  sets.matte.frame(x, y, z, yaw);
  for (let i = 0; i < 70; i++) {
    const turn = rng.range(0, Math.PI);
    const long = rng.range(0.015, 0.05);
    const lx = Math.cos(turn) * long;
    const lz = Math.sin(turn) * long;
    const nx = -Math.sin(turn) * 0.002;
    const nz = Math.cos(turn) * 0.002;
    const u = rng.range(-0.46, 0.46) * wide;
    const w = rng.range(-0.46, 0.46) * deep;
    const low = tall * 0.995;
    const high = low + rng.range(0.006, 0.03);
    const color = rng.pick(['#cdb77f', '#bca468', '#dccb98']);
    sets.matte.quad(color, [u - lx + nx, low, w - lz + nz, u + lx + nx, high, w + lz + nz, u + lx - nx, high, w + lz - nz, u - lx - nx, low, w - lz - nz]);
  }
  for (const sx of [-0.23, 0.23]) sets.matte.part(shapes.box, '#5f7d96', sx, tall * 0.508, 0, 0.006, tall * 1.03, deep * 1.03);
};

/** A road tyre; stacks of them mark the run-off at club tracks. */
export const tyreStack = (k: Kit, x: number, y: number, z: number, count: number, color: string): void => {
  const { sets, shapes, rng } = k;
  sets.matte.frame(x, y, z);
  for (let i = 0; i < count; i++) {
    const dx = rng.range(-0.02, 0.02);
    const dz = rng.range(-0.02, 0.02);
    const top = i === count - 1;
    sets.matte.part(shapes.tyre, top ? color : rng.pick(['#1b1b1c', '#222120', '#191a1c']), dx, (i + 0.5) * TYRE, dz, 0.3, TYRE * 1.04, 0.3, 0, rng.range(0, 3));
    // The dark inside, below the rim.
    if (top) sets.matte.part(shapes.wheel, '#060606', dx, (i + 0.3) * TYRE, dz, 0.18, 0.004, 0.18);
  }
};

/** A tall pennant on a pole; the flag flies towards +x. */
export const flag = (k: Kit, x: number, y: number, z: number, color: string): void => {
  const { sets, shapes, cloth, rng } = k;
  const h = rng.range(2.2, 2.9);
  sets.metal.frame(x, y, z);
  sets.metal.link(shapes.rod, '#c4c8cd', 0, 0, 0, 0, h, 0, 0.018);
  sets.metal.part(shapes.bead, '#d9a92a', 0, h + 0.02, 0, 0.035, 0.035, 0.035);
  cloth.pennant(color, [x, y + h - 0.03, z], [x, y + h - 0.53, z], [x + 0.85, y + h - 0.3, z + rng.range(-0.2, 0.2)]);
};

/** A printed banner stretched between two posts, readable from the direction nx, nz. */
export const bannerStand = (k: Kit, x: number, y: number, z: number, nx: number, nz: number, id: BannerId, width = 2.4, lift = 0.25): void => {
  const { sets, shapes } = k;
  const h = width / 4;
  const rx = (nz * width) / 2;
  const rz = (-nx * width) / 2;
  sets.metal.frame();
  for (const side of [1, -1]) {
    const px = x + rx * side;
    const pz = z + rz * side;
    sets.metal.link(shapes.rod, '#9aa0a6', px, y, pz, px, y + lift + h + 0.05, pz, 0.02);
  }
  const off = 0.008;
  sign(sets.signs, bannerRect(id), x + nx * off, y + lift + h / 2, z + nz * off, nx, nz, width, h);
  sign(sets.signs, bannerRect(id), x - nx * off, y + lift + h / 2, z - nz * off, -nx, -nz, width, h);
};

export const crate = (k: Kit, x: number, y: number, z: number, yaw: number, size: number): void => {
  const { sets, shapes, rng } = k;
  const [w, h, d] = [size, size * 0.6, size * 0.7];
  sets.matte.frame(x, y, z, yaw);
  if (rng.next() < 0.45) {
    // A flight case: painted panels in aluminium edges, a lid, latches and a handle.
    sets.gloss.frame(x, y, z, yaw);
    sets.metal.frame(x, y, z, yaw);
    sets.gloss.part(shapes.box, rng.pick(['#2f4d70', '#3d4a3a', '#26282c', '#6b2a22']), 0, h / 2, 0, w * 0.985, h * 0.985, d * 0.985);
    const e = 0.018;
    for (const sx of [-0.5, 0.5]) for (const sz of [-0.5, 0.5]) sets.metal.part(shapes.box, '#a9aeb4', sx * (w - e), h / 2, sz * (d - e), e, h, e);
    for (const py of [e / 2, h * 0.7, h * 0.7 + e * 1.2, h - e / 2]) {
      for (const sz of [-0.5, 0.5]) sets.metal.part(shapes.box, '#a9aeb4', 0, py, sz * (d - e), w, e, e);
      for (const sx of [-0.5, 0.5]) sets.metal.part(shapes.box, '#a9aeb4', sx * (w - e), py, 0, e, e, d);
    }
    for (const sz of [-1, 1]) {
      for (const sx of [-0.28, 0.28]) sets.metal.part(shapes.box, '#d3d6d9', sx * w, h * 0.71, sz * (d / 2 + 0.004), 0.05, 0.055, 0.012);
      sets.matte.part(shapes.box, '#17181a', 0, h * 0.42, sz * (d / 2 + 0.006), 0.13, 0.03, 0.018);
    }
    return;
  }
  // A crate of boards nailed to a frame, with a dark gap between every two.
  const tones = ['#94714a', '#8a6842', '#a07d54', '#7f603d'];
  sets.matte.part(shapes.box, '#241a10', 0, h / 2, 0, w * 0.94, h * 0.96, d * 0.94);
  const rows = 4;
  const board = h / rows;
  for (let i = 0; i < rows; i++) {
    const py = (i + 0.5) * board;
    for (const sz of [-1, 1]) sets.matte.part(shapes.box, rng.pick(tones), 0, py, sz * (d / 2 - 0.012), w * 0.99, board - 0.01, 0.014);
    for (const sx of [-1, 1]) sets.matte.part(shapes.box, rng.pick(tones), sx * (w / 2 - 0.012), py, 0, 0.014, board - 0.01, d * 0.97);
  }
  for (let i = 0; i < 5; i++) sets.matte.part(shapes.box, rng.pick(tones), 0, h - 0.004, ((i + 0.5) / 5 - 0.5) * d, w * 1.02, 0.016, d / 5 - 0.008);
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) sets.matte.part(shapes.box, '#6d5133', sx * (w / 2 - 0.03), h / 2, sz * (d / 2 + 0.002), 0.055, h * 0.98, 0.016);
    sets.matte.link(shapes.box, '#77593a', -w / 2 + 0.06, 0.04, sz * (d / 2 + 0.002), w / 2 - 0.06, h - 0.04, sz * (d / 2 + 0.002), 0.045, 0.014);
  }
};

/** Three carpeted steps in front of a wall of sponsors. */
export const podium = (k: Kit, x: number, y: number, z: number, yaw: number): void => {
  const { sets, shapes } = k;
  const { deep, wall } = PODIUM;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  /** Local metres, right and ahead, on the ground. */
  const at = (right: number, ahead: number): readonly [number, number] => [x + right * c + ahead * s, z - right * s + ahead * c];
  for (const set of [sets.matte, sets.gloss, sets.metal]) set.frame(x, y, z, yaw);
  PODIUM_STEPS.forEach(({ right, rise }, i) => {
    sets.gloss.part(shapes.box, '#e9e6dc', right, rise / 2 - 0.06, 0.04, 0.872, rise + 0.1, deep - 0.1);
    sets.matte.part(shapes.box, i === 0 ? '#c9571c' : '#2a2f38', right, rise - 0.012, 0.04, 0.876, 0.024, deep - 0.08);
    sets.metal.part(shapes.box, '#c5cad0', right, rise - 0.01, deep / 2 + 0.004, 0.878, 0.026, 0.014);
  });
  // The wall behind: a frame of tubes on two feet with the sponsors' boards on it, dark at the back.
  const back = -deep / 2 + 0.03;
  for (const side of [-1.33, 1.33]) {
    sets.metal.link(shapes.rod, '#aeb3ba', side, 0, back, side, wall + 0.04, back, 0.022);
    sets.metal.link(shapes.rod, '#aeb3ba', side, 1.4, back, side, 0.02, back - 0.55, 0.016);
    sets.metal.part(shapes.box, '#3a3d44', side, 0.03, back - 0.25, 0.09, 0.05, 0.7);
  }
  const rows = 6;
  const columns = 3;
  const tall = 0.37;
  const low = wall - rows * tall;
  sets.matte.part(shapes.box, '#1b1e24', 0, low + (rows * tall) / 2, back, 2.66, rows * tall + 0.03, 0.03);
  // Small prints with air between them: the people in front are the picture.
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      const [bx, bz] = at((column - (columns - 1) / 2) * 0.87, back + 0.02);
      const id = (row + column) % 2 === 0 ? 'tenths' : sponsor(1 + ((row * 3 + column) % 7));
      sign(sets.signs, bannerRect(id), bx, y + low + (row + 0.5) * tall, bz, s, c, 0.72, 0.18);
    }
  PODIUM_STEPS.forEach(({ right, rise }, i) => {
    const [nx, nz] = at(right, deep / 2 + 0.002);
    const size = Math.min(0.24, rise - 0.05);
    sign(sets.signs, plateRect(i + 1), nx, y + rise / 2 - 0.008, nz, s, c, size, size);
  });
};
