import type { Rng } from '@/shared';
import { TYRE } from '../furniture';
import type { BannerId } from './atlas';
import { bannerRect, sign } from './atlas';
import type { Cloth } from './cloth';
import type { Sets, Shapes, Site } from './kit';

export const BRIGHT = ['#f26a1b', '#2d6fb0', '#e8c13a', '#c8352c', '#2f8f5b', '#e8e4da'] as const;
const SPONSORS: readonly BannerId[] = ['tenths', 'kilowatt', 'parrot', 'mudlark', 'hobbies', 'orchard', 'slidewell', 'owl', 'venue'];

export const sponsor = (i: number): BannerId => SPONSORS[((i % SPONSORS.length) + SPONSORS.length) % SPONSORS.length] ?? 'tenths';

/** A tent peg, a pit table or a mast: everything the venues put together. */
export interface Kit {
  readonly site: Site;
  readonly sets: Sets;
  readonly shapes: Shapes;
  readonly cloth: Cloth;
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
  sets.matte.frame(x, y, z, yaw);
  sets.matte.part(shapes.box, rng.pick(['#c9a449', '#b8943f', '#d1b05a']), 0, 0.2, 0, 0.95, 0.4, 0.46, 0, rng.range(-0.06, 0.06));
  for (const sx of [-0.24, 0.24]) sets.matte.part(shapes.box, '#5d4a22', sx, 0.2, 0, 0.025, 0.412, 0.472);
};

/** A road tyre; stacks of them mark the run-off at club tracks. */
export const tyreStack = (k: Kit, x: number, y: number, z: number, count: number, color: string): void => {
  const { sets, shapes, rng } = k;
  sets.matte.frame(x, y, z);
  for (let i = 0; i < count; i++) {
    const dx = rng.range(-0.02, 0.02);
    sets.matte.part(shapes.wheel, i === count - 1 ? color : '#1a1a1b', dx, (i + 0.5) * TYRE, 0, 0.3, 0.17, 0.3);
    sets.matte.part(shapes.wheel, '#050505', dx, 0.001 + (i + 1) * TYRE, 0, 0.14, 0.004, 0.14);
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
  sets.matte.frame(x, y, z, yaw);
  sets.matte.part(shapes.box, rng.pick(['#8e6b43', '#3b5f86', '#5b6b4a', '#7d7f84']), 0, size * 0.3, 0, size, size * 0.6, size * 0.7);
  sets.matte.part(shapes.box, '#2e2a25', 0, size * 0.62, 0, size * 1.03, size * 0.05, size * 0.73);
};
