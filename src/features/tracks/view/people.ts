import type { Rng } from '@/shared';
import type { Builder, Shapes } from './kit';

/** Grown-ups at their real height, about 1.75 m, next to cars of 40 cm. */
export type Pose = 'stand' | 'drive' | 'kneel' | 'sit' | 'cheer' | 'run' | 'fuel' | 'pack' | 'win' | 'clap';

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

/** Hair that goes with a dark skin; the lighter colours are kept for the others. */
const DARK_SKINS = ['#8d5a3b', '#5f3c29'];
const DARK_HAIR = ['#2a1b12', '#141212', '#8f8a84'];

export const randomLook = (rng: Rng): Look => {
  const shirt = rng.pick(SHIRTS);
  const pants = rng.pick(PANTS);
  const skin = rng.pick(SKINS);
  const hair = rng.pick(HAIR);
  return {
    shirt,
    pants,
    skin,
    hair: DARK_SKINS.includes(skin) && !DARK_HAIR.includes(hair) ? '#1b1411' : hair,
    cap: rng.next() < 0.45 ? rng.pick(CAPS) : null,
    shades: rng.next() < 0.3,
    beard: rng.next() < 0.25,
  };
};

/** Lengths of a runner's leg, hip to knee and knee to ankle. */
const THIGH = 0.43;
const SHIN = 0.4;

/** How far above the easy reach the winner holds the cup at a point of the cycle, m. */
const cupLift = (phase: number): number => 0.05 * Math.sin(phase * Math.PI * 2);
/** Where the hands of somebody in the 'win' pose hold the cup: height above the feet and distance ahead of them, m. */
export const cupAt = (phase: number): readonly [number, number] => [1.83 + cupLift(phase), 0.14];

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
  /** Where in the cycle of a pose that moves, 0 to 1. */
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
  /** How far this leg is through its swing; the arm on the same side goes the other way. */
  const cycle = (side: number): number => (phase + (side > 0 ? 0 : 0.5)) * Math.PI * 2;
  /** Angles of thigh and shin while running. The leg folds as it comes forward and is nearly straight when it pushes. */
  const swing = (side: number): readonly [number, number] => {
    const thigh = 0.15 + 0.75 * Math.sin(cycle(side));
    return [thigh, thigh - 0.25 - 1.25 * Math.max(0, Math.cos(cycle(side)))];
  };
  const drop = ([thigh, shin]: readonly [number, number]): number => THIGH * Math.cos(thigh) + SHIN * Math.cos(shin);
  // A runner's hips ride on the leg that carries: the foot is on the ground, but for a short flight between steps.
  /** Leaning far over the pit wall to a car. */
  const reach = pose === 'fuel' || pose === 'pack';
  const hipY = reach ? 0.84 : pose === 'kneel' ? 0.52 : pose === 'sit' ? 0.55 : pose === 'run' ? Math.max(0.85, 0.09 + Math.max(drop(swing(1)), drop(swing(-1)))) : 0.93;
  const chestY = hipY + (reach ? 0.16 : pose === 'kneel' ? 0.38 : 0.47);
  const lean = reach ? 0.5 : pose === 'run' ? 0.1 : pose === 'kneel' ? 0.36 : pose === 'sit' ? -0.04 : 0;

  for (const side of [1, -1]) {
    let knee: number[] = [side * 0.11, 0.5, 0.01];
    let ankle: number[] = [side * 0.12, 0.09, 0];
    /** How far the toes point down. */
    let toes = 0;
    if (pose === 'sit') {
      knee = [side * 0.12, 0.56, 0.42];
      ankle = [side * 0.13, 0.09, 0.45];
    } else if (pose === 'kneel') {
      knee = side > 0 ? [0.17, 0.5, 0.34] : [-0.12, 0.08, 0.1];
      ankle = side > 0 ? [0.19, 0.09, 0.26] : [-0.13, 0.16, -0.3];
      if (side < 0) toes = 1.1;
    } else if (reach) {
      // One foot back against the weight of the arms.
      knee = side > 0 ? [0.12, 0.49, 0.08] : [-0.12, 0.49, -0.12];
      ankle = side > 0 ? [0.13, 0.09, 0.02] : [-0.13, 0.12, -0.34];
      if (side < 0) toes = 0.4;
    } else if (pose === 'run') {
      const [thigh, shin] = swing(side);
      knee = [side * 0.1, hipY - THIGH * Math.cos(thigh), THIGH * Math.sin(thigh)];
      ankle = [side * 0.1, (knee[1] ?? 0) - SHIN * Math.cos(shin), (knee[2] ?? 0) + SHIN * Math.sin(shin)];
      toes = Math.max(0, -shin * 0.8 - 0.1);
    }
    link(s.taper, look.pants, [side * 0.095, hipY, 0], knee, 0.085);
    link(s.taper, look.pants, knee, ankle, 0.066);
    part(s.ball, look.pants, knee[0] ?? 0, knee[1] ?? 0, knee[2] ?? 0, 0.067, 0.067, 0.067);
    // The shoe turns about the ankle: a pale sole, a rounded toe and a heel cup.
    const [ax = 0, ay = 0, az = 0] = ankle;
    const tilt = Math.cos(toes);
    const dip = Math.sin(toes);
    const shoePart = (g: Parameters<Builder['part']>[0], c: string, up: number, ahead: number, w: number, h: number, d: number): void =>
      part(g, c, ax, ay + up * tilt - ahead * dip, az + up * dip + ahead * tilt, w, h, d, toes);
    shoePart(s.box, '#b9b4a8', -0.079, 0.05, 0.088, 0.022, 0.23);
    shoePart(s.ball, shoe, -0.05, 0.095, 0.05, 0.042, 0.09);
    shoePart(s.ball, shoe, -0.032, 0, 0.05, 0.062, 0.075);
  }
  part(s.ball, look.pants, 0, hipY + 0.02, 0, 0.165, 0.11, 0.12);
  const shirt = look.vest ?? look.shirt;
  link(s.taper, shirt, [0, chestY + 0.02, lean], [0, hipY + 0.04, 0], 0.19, 0.125);
  // The chest rounds off into sloping shoulders.
  part(s.ball, shirt, 0, chestY + 0.012, lean, 0.186, 0.07, 0.121);
  part(s.ball, look.shirt, 0, chestY + 0.035, lean, 0.12, 0.088, 0.075);
  if (look.vest) {
    // The band leans with the back.
    const back = chestY - hipY;
    part(s.tube, '#d9dde0', 0, chestY - 0.22, lean * (1 - 0.22 / back), 0.17, 0.045, 0.118, Math.atan2(lean, back));
    part(s.ball, look.vest, 0, chestY - 0.02, lean, 0.17, 0.1, 0.132);
  }
  const headY = chestY + (reach ? 0.15 : 0.25);
  const headZ = reach || pose === 'kneel' ? lean + 0.1 : lean * 1.35;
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
      const sway = 0.12 * Math.sin(phase * Math.PI * 2);
      elbow = [0.36 + sway * 0.4, chestY + 0.16, 0];
      hand = [0.33 + sway, chestY + 0.45, 0.04];
    } else if (pose === 'run') {
      const arm = -0.8 * Math.sin(cycle(side));
      elbow = [side * 0.27, chestY - 0.27 * Math.cos(arm), lean + 0.27 * Math.sin(arm)];
      hand = [side * 0.21, (elbow[1] ?? 0) + 0.06 + 0.1 * arm, (elbow[2] ?? 0) + 0.23];
    } else if (pose === 'win') {
      // Both hands on the cup, high over the head.
      const up = cupLift(phase);
      elbow = [side * 0.3, chestY + 0.17 + up * 0.5, 0.1];
      hand = [side * 0.13, chestY + 0.43 + up, 0.14];
    } else if (pose === 'clap') {
      const apart = 0.02 + 0.1 * Math.abs(Math.sin(phase * Math.PI * 2));
      elbow = [side * 0.29, chestY - 0.27, 0.08];
      hand = [side * apart, chestY - 0.1, 0.3];
    } else if (reach) {
      elbow = [side * 0.25, chestY - 0.25, lean + 0.17];
      hand = [side * 0.075, 0.47, lean + 0.37];
    } else if (pose === 'kneel') {
      // Down to the car in front.
      elbow = [side * 0.27, chestY - 0.27, lean + 0.12];
      hand = [side * 0.13, 0.32, lean + 0.3];
    } else if (pose === 'sit') {
      elbow = [side * 0.25, chestY - 0.29, 0.05];
      hand = [side * 0.14, hipY + 0.1, 0.28];
    }
    part(s.ball, look.shirt, shoulder[0] ?? 0, shoulder[1] ?? 0, shoulder[2] ?? 0, 0.068, 0.066, 0.066);
    link(s.taper, look.shirt, shoulder, elbow, 0.062, 0.062);
    part(s.bead, look.skin, elbow[0] ?? 0, elbow[1] ?? 0, elbow[2] ?? 0, 0.041, 0.041, 0.041);
    link(s.taper, look.skin, elbow, hand, 0.042);
    part(s.bead, look.skin, hand[0] ?? 0, hand[1] ?? 0, hand[2] ?? 0, 0.036, 0.045, 0.036);
  }

  if (pose === 'fuel') {
    // A fuel gun: the bottle in both hands, the long spout to the tank.
    link(s.rod, '#e9e4d6', [0, 0.58, lean + 0.3], [0, 0.4, lean + 0.46], 0.048);
    link(s.rod, '#c6402c', [0, 0.4, lean + 0.46], [0, 0.375, lean + 0.485], 0.03);
    link(s.rod, '#8d9298', [0, 0.375, lean + 0.485], [0, 0.15, lean + 0.66], 0.009);
  } else if (pose === 'pack') {
    part(s.box, '#f26a1b', 0, 0.4, lean + 0.43, 0.2, 0.055, 0.1, 0.35);
    part(s.box, '#15181d', 0, 0.415, lean + 0.425, 0.09, 0.05, 0.102, 0.35);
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
