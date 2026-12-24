import type { Rng } from '@/shared';
import type { Builder, Shapes } from './kit';

/** Grown-ups at their real height, about 1.75 m, next to cars of 40 cm. */
export type Pose = 'stand' | 'drive' | 'kneel' | 'sit' | 'cheer' | 'run';

export interface Look {
  readonly shirt: string;
  readonly pants: string;
  readonly skin: string;
  readonly hair: string;
  readonly cap: string | null;
  readonly shades?: boolean;
  readonly beard?: boolean;
  /** High-visibility vest of a turn marshal. */
  readonly vest?: string;
}

const SHIRTS = ['#c6402c', '#2d5f8f', '#3d6b46', '#d8c9a3', '#3a3d45', '#e07b2a', '#7a3f63', '#e8e4da', '#1f2a3d', '#8a8f96'];
const PANTS = ['#2b3244', '#4a4036', '#23262c', '#6b5f48', '#31425c'];
const SKINS = ['#e3b08c', '#c98d64', '#8d5a3b', '#f0c4a0', '#5f3c29'];
const HAIR = ['#2a1b12', '#5a3a1e', '#b0834a', '#141212', '#8f8a84', '#7a2f17'];
const CAPS = ['#15181d', '#f26a1b', '#2d5f8f', '#e8e4da', '#3d6b46'];

export const randomLook = (rng: Rng): Look => ({
  shirt: rng.pick(SHIRTS),
  pants: rng.pick(PANTS),
  skin: rng.pick(SKINS),
  hair: rng.pick(HAIR),
  cap: rng.next() < 0.45 ? rng.pick(CAPS) : null,
  shades: rng.next() < 0.3,
  beard: rng.next() < 0.25,
});

/** One person standing with their feet at x, y, z, facing `yaw`. */
export const figure = (
  b: Builder,
  s: Shapes,
  x: number,
  y: number,
  z: number,
  yaw: number,
  look: Look,
  pose: Pose,
  scale = 1,
  /** Where in the running cycle, 0 to 1. */
  phase = 0,
): void => {
  b.frame(x, y, z, yaw);
  const k = scale;
  const part = (g: Parameters<Builder['part']>[0], c: string, px: number, py: number, pz: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0): void => {
    b.part(g, c, px * k, py * k, pz * k, sx * k, sy * k, sz * k, rx, ry, rz);
  };
  const link = (g: Parameters<Builder['link']>[0], c: string, a: readonly number[], e: readonly number[], r: number, d = r): void => {
    b.link(g, c, (a[0] ?? 0) * k, (a[1] ?? 0) * k, (a[2] ?? 0) * k, (e[0] ?? 0) * k, (e[1] ?? 0) * k, (e[2] ?? 0) * k, r * k, d * k);
  };
  const shoe = '#1b1a19';
  // Where the hips and chest are depends on the pose; the rest hangs off them.
  const hipY = pose === 'kneel' ? 0.52 : pose === 'sit' ? 0.55 : 0.93;
  const chestY = hipY + 0.47;
  const lean = pose === 'run' ? 0.1 : pose === 'kneel' ? 0.14 : pose === 'sit' ? -0.04 : 0;

  /** How far this leg is through its swing; the arm on the same side goes the other way. */
  const cycle = (side: number): number => (phase + (side > 0 ? 0 : 0.5)) * Math.PI * 2;

  for (const side of [1, -1]) {
    let knee: number[] = [side * 0.11, 0.5, 0.01];
    let ankle: number[] = [side * 0.12, 0.09, 0];
    if (pose === 'sit') {
      knee = [side * 0.12, 0.56, 0.42];
      ankle = [side * 0.13, 0.09, 0.45];
    } else if (pose === 'kneel') {
      knee = side > 0 ? [0.13, 0.52, 0.38] : [-0.12, 0.08, 0.12];
      ankle = side > 0 ? [0.13, 0.09, 0.36] : [-0.13, 0.08, -0.3];
    } else if (pose === 'run') {
      const thigh = 0.15 + 0.75 * Math.sin(cycle(side));
      // The leg folds while it comes forward and is nearly straight when it pushes.
      const shin = thigh - 0.25 - 1.25 * Math.max(0, Math.cos(cycle(side)));
      knee = [side * 0.1, hipY - 0.43 * Math.cos(thigh), 0.43 * Math.sin(thigh)];
      ankle = [side * 0.1, (knee[1] ?? 0) - 0.4 * Math.cos(shin), (knee[2] ?? 0) + 0.4 * Math.sin(shin)];
    }
    link(s.taper, look.pants, [side * 0.095, hipY, 0], knee, 0.085);
    link(s.taper, look.pants, knee, ankle, 0.066);
    const flat = pose === 'kneel' && side < 0;
    part(s.box, shoe, ankle[0] ?? 0, pose === 'run' ? Math.max(0.045, (ankle[1] ?? 0) - 0.04) : flat ? 0.06 : 0.045, (ankle[2] ?? 0) + (flat ? -0.08 : 0.05), 0.11, 0.09, 0.26);
  }
  part(s.ball, look.pants, 0, hipY + 0.02, 0, 0.165, 0.11, 0.12);
  const shirt = look.vest ?? look.shirt;
  link(s.taper, shirt, [0, chestY + 0.02, lean], [0, hipY + 0.04, 0], 0.19, 0.125);
  part(s.ball, look.shirt, 0, chestY, lean, 0.225, 0.085, 0.12);
  if (look.vest) {
    part(s.tube, '#d9dde0', 0, chestY - 0.22, lean * 0.6, 0.166, 0.045, 0.114);
    part(s.ball, look.vest, 0, chestY - 0.02, lean, 0.17, 0.1, 0.132);
  }
  const headY = chestY + 0.25;
  const headZ = lean * 1.35;
  link(s.rod, look.skin, [0, chestY + 0.02, lean], [0, headY - 0.07, headZ], 0.05);
  part(s.ball, look.skin, 0, headY, headZ, 0.103, 0.125, 0.11);
  part(s.dome, look.cap ?? look.hair, 0, headY + 0.028, headZ - 0.008, 0.112, 0.105, 0.12, -0.12);
  if (look.cap) part(s.box, look.cap, 0, headY + 0.052, headZ + 0.125, 0.1, 0.014, 0.085);
  else part(s.ball, look.hair, 0, headY + 0.005, headZ - 0.035, 0.108, 0.11, 0.095);
  // A face, so nobody at the pit wall is a mannequin: nose, ears, brows and eyes or sunglasses.
  const face = headZ + 0.1;
  part(s.bead, look.skin, 0, headY - 0.018, face + 0.008, 0.015, 0.023, 0.02);
  part(s.box, '#7d4436', 0, headY - 0.062, face - 0.016, 0.044, 0.008, 0.014);
  if (look.beard) part(s.ball, look.hair, 0, headY - 0.076, headZ + 0.036, 0.074, 0.05, 0.066);
  if (look.shades) part(s.box, '#111317', 0, headY + 0.012, face - 0.012, 0.142, 0.03, 0.03);
  for (const side of [1, -1]) {
    part(s.bead, look.skin, side * 0.102, headY - 0.004, headZ, 0.014, 0.03, 0.02);
    if (look.shades) continue;
    part(s.bead, '#f1ede4', side * 0.037, headY + 0.01, face - 0.016, 0.016, 0.01, 0.012);
    part(s.bead, '#231a14', side * 0.037, headY + 0.01, face - 0.007, 0.008, 0.009, 0.007);
    part(s.box, look.hair, side * 0.038, headY + 0.031, face - 0.014, 0.036, 0.007, 0.012);
  }

  for (const side of [1, -1]) {
    const shoulder = [side * 0.23, chestY - 0.01, lean];
    let elbow = [side * 0.27, chestY - 0.3, lean];
    let hand = [side * 0.28, chestY - 0.56, lean + 0.04];
    if (pose === 'drive') {
      elbow = [side * 0.24, chestY - 0.27, 0.06];
      hand = [side * 0.1, chestY - 0.29, 0.27];
    } else if (pose === 'cheer' && side > 0) {
      elbow = [0.36, chestY + 0.16, 0];
      hand = [0.33, chestY + 0.45, 0.04];
    } else if (pose === 'run') {
      const swing = -0.8 * Math.sin(cycle(side));
      elbow = [side * 0.27, chestY - 0.27 * Math.cos(swing), lean + 0.27 * Math.sin(swing)];
      hand = [side * 0.21, (elbow[1] ?? 0) + 0.06 + 0.1 * swing, (elbow[2] ?? 0) + 0.23];
    } else if (pose === 'kneel') {
      elbow = [side * 0.24, chestY - 0.24, lean + 0.14];
      hand = [side * 0.1, chestY - 0.3, lean + 0.38];
    } else if (pose === 'sit') {
      elbow = [side * 0.25, chestY - 0.29, 0.05];
      hand = [side * 0.14, hipY + 0.1, 0.28];
    }
    link(s.taper, look.shirt, shoulder, elbow, 0.058);
    link(s.taper, look.skin, elbow, hand, 0.042);
    part(s.bead, look.skin, hand[0] ?? 0, hand[1] ?? 0, hand[2] ?? 0, 0.036, 0.045, 0.036);
  }

  if (pose === 'drive') {
    const ty = chestY - 0.27;
    part(s.box, '#181a1f', 0, ty, 0.31, 0.17, 0.085, 0.07);
    part(s.box, '#f26a1b', 0, ty + 0.046, 0.31, 0.12, 0.012, 0.05);
    part(s.rod, '#262930', -0.105, ty + 0.01, 0.31, 0.04, 0.035, 0.04, 0, 0, Math.PI / 2);
    part(s.box, '#181a1f', 0.04, ty - 0.08, 0.3, 0.035, 0.09, 0.045);
    link(s.rod, '#c9ccd2', [0.055, ty + 0.04, 0.31], [0.06, ty + 0.21, 0.36], 0.006);
  }
};

/** A folding chair for a seated figure, centred under its hips. */
export const chair = (b: Builder, s: Shapes, x: number, y: number, z: number, yaw: number, color: string): void => {
  b.frame(x, y, z, yaw);
  b.part(s.box, color, 0, 0.46, 0.02, 0.46, 0.04, 0.42);
  b.part(s.box, color, 0, 0.74, -0.21, 0.46, 0.34, 0.035, -0.14);
  for (const side of [1, -1]) {
    b.link(s.rod, '#8d9298', side * 0.21, 0, 0.21, side * 0.21, 0.46, -0.12, 0.013);
    b.link(s.rod, '#8d9298', side * 0.21, 0, -0.22, side * 0.21, 0.6, 0.02, 0.013);
    b.link(s.rod, '#8d9298', side * 0.21, 0.46, -0.18, side * 0.21, 0.88, -0.23, 0.013);
  }
};
