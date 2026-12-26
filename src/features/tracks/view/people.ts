import * as THREE from 'three';
import type { Rng } from '@/shared';
import { clamp01 } from '@/shared';
import type { Builder, Shapes } from './kit';

/** Grown-ups at their real height, about 1.75 m, next to cars of 40 cm. */
export type Pose = 'stand' | 'drive' | 'kneel' | 'sit' | 'cheer' | 'run' | 'fuel' | 'pack' | 'win' | 'clap' | 'shelter' | 'hold' | 'haul' | 'mark';

/** The stick of an umbrella in the hand of a figure one unit tall in scale: from the grip to the tip. */
export const STICK = [[0.17, 1.2, 0.27], [0.06, 2.14, 0.08]] as const;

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
const GREY = '#8f8a84';
const HAIR = ['#2a1b12', '#5a3a1e', '#b0834a', '#141212', GREY, '#7a2f17'];
const CAPS = ['#15181d', '#f26a1b', '#2d5f8f', '#e8e4da', '#3d6b46'];

/** Hair that goes with a dark skin; the lighter colours are kept for the others. */
const DARK_SKINS = ['#8d5a3b', '#5f3c29'];
const DARK_HAIR = ['#2a1b12', '#141212', GREY];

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

/** What people do with their arms while they wait. */
const STANCES = ['easy', 'hips', 'folded', 'pocket', 'behind'] as const;

/** How women wear their hair. Curls only without a cap. */
const HAIRDOS = ['ponytail', 'bob', 'bun', 'loose', 'curls'] as const;

/** What else sets people apart, always the same for the same look: how stout they are, 0 to 1, what they wear, how they stand and where they look, radians. */
const habits = (look: Look): { readonly stance: (typeof STANCES)[number]; readonly leg: 1 | -1; readonly turn: number; readonly stout: number; readonly shorts: boolean; readonly sleeves: boolean; readonly long: boolean; readonly woman: boolean; readonly hairdo: (typeof HAIRDOS)[number] } => {
  let n = 11;
  for (const letter of look.pants + look.skin + look.hair + (look.cap ?? '')) n = (n * 31 + (letter.codePointAt(0) ?? 0)) % 100_003;
  return { stance: STANCES[n % STANCES.length] ?? 'easy', leg: n % 4 < 2 ? 1 : -1, turn: ((n % 41) / 40 - 0.5) * 0.7, stout: ((n % 89) / 88) ** 2, shorts: !look.vest && n % 7 < 2, sleeves: n % 5 === 0, long: n % 3 === 0, woman: n % 53 < 24, hairdo: HAIRDOS[n % 37 % HAIRDOS.length] ?? 'bob' };
};

/** A ring of a limb: how far along the two bones (0 to 1 the first, 1 to 2 the second), half width and half depth. */
type Ring = readonly [number, number, number];
const LEG: readonly Ring[] = [[0, 0.058, 0.086], [0.12, 0.068, 0.09], [0.35, 0.082, 0.088], [0.75, 0.067, 0.072], [1, 0.062, 0.066], [1.25, 0.059, 0.066], [1.65, 0.053, 0.058], [1.98, 0.054, 0.06], [2.02, 0.036, 0.04]];
const SHORTS: readonly Ring[] = [[0, 0.058, 0.086], [0.12, 0.068, 0.09], [0.35, 0.087, 0.092], [0.8, 0.081, 0.086], [0.85, 0.05, 0.055]];
const CALF: readonly Ring[] = [[0.7, 0.056, 0.06], [1, 0.05, 0.053], [1.25, 0.05, 0.056], [1.6, 0.038, 0.042], [2.05, 0.033, 0.038]];
const SLEEVE: readonly Ring[] = [[0, 0.06, 0.064], [0.3, 0.058, 0.06], [0.66, 0.058, 0.058], [0.7, 0.036, 0.036]];
const LONG_SLEEVE: readonly Ring[] = [[0, 0.06, 0.064], [0.4, 0.055, 0.056], [0.8, 0.047, 0.047], [1, 0.046, 0.046], [1.3, 0.044, 0.044], [1.8, 0.035, 0.034], [1.83, 0.02, 0.02]];
const ARM: readonly Ring[] = [[0.55, 0.043, 0.043], [0.85, 0.038, 0.039], [1, 0.037, 0.038], [1.3, 0.038, 0.037], [1.65, 0.029, 0.026], [1.84, 0.025, 0.021]];
const PADDED_SLEEVE: readonly Ring[] = LONG_SLEEVE.map(([t, w, d]) => [t, w + 0.014, d + 0.014]);
const HAND: readonly Ring[] = [[1.8, 0.024, 0.02], [1.92, 0.036, 0.021], [2.06, 0.038, 0.021], [2.18, 0.031, 0.017], [2.24, 0.006, 0.004]];
/** Head, chin to crown: height and depth from its middle, half width, half depth. */
const HEAD = [[-0.122, 0.03, 0.02, 0.022], [-0.108, 0.026, 0.044, 0.05], [-0.075, 0.013, 0.061, 0.076], [-0.03, 0.004, 0.073, 0.094], [0.02, 0, 0.078, 0.1], [0.06, -0.004, 0.07, 0.09], [0.088, -0.008, 0.045, 0.058], [0.104, -0.01, 0.01, 0.013]] as const;
const BEARD = [[-0.134, 0.032, 0.02, 0.024], [-0.115, 0.028, 0.049, 0.057], [-0.078, 0.014, 0.066, 0.081], [-0.045, 0.003, 0.069, 0.088]] as const;
/** Shirt, hem to neck: metres up the back from the hips, half width and half depth; the last is how much a belly adds. */
const TORSO = [[-0.064, 0.13, 0.09, 0.02], [-0.06, 0.16, 0.115, 0.036], [-0.045, 0.161, 0.116, 0.037], [0, 0.16, 0.116, 0.04], [0.12, 0.149, 0.109, 0.05], [0.25, 0.159, 0.115, 0.03], [0.36, 0.178, 0.121, 0.01], [0.43, 0.187, 0.112, 0], [0.475, 0.176, 0.096, 0], [0.515, 0.122, 0.078, 0], [0.55, 0.066, 0.06, 0]] as const;

/** How wide a woman's back is next to TORSO, at this distance up from the hips: a waist between broader hips and narrower shoulders. */
const waisted = (up: number): number => (up < 0.02 ? 1.05 : up < 0.14 ? 1.05 - ((up - 0.02) / 0.12) * 0.17 : 0.88);

/** Lengths of a runner's leg, hip to knee and knee to ankle. */
const THIGH = 0.43;
const SHIN = 0.4;

/** How far above the easy reach the winner holds the cup at a point of the cycle, m. */
const cupLift = (phase: number): number => 0.05 * Math.sin(phase * Math.PI * 2);
/** Where the hands of somebody in the 'win' pose hold the cup: height above the feet and distance ahead of them, m. */
export const cupAt = (phase: number): readonly [number, number] => [1.83 + cupLift(phase), 0.14];

/** Height of a car's floor in the hands of somebody in the 'hold' pose, and how far ahead of them it is, m. */
export const HELD_AT = 1.12;
export const HELD_AHEAD = 0.4;

/** Where the right hand of a judge in the 'mark' pose is, who sits and holds up a card: aside, up and ahead, m. */
export const CARD_HAND = [-0.2, 1.42, 0.24] as const;

/** One person standing with their feet at x, y, z, facing `yaw`. */
export const figure = (
  b: Builder,
  s: Shapes,
  x: number,
  y: number,
  z: number,
  yaw: number,
  worn: Look,
  pose: Pose,
  scale = 1,
  /** Where in the cycle of a pose that moves, 0 to 1. */
  phase = 0,
): void => {
  b.frame(x, y, z, yaw);
  const child = scale < 0.8;
  const look = child ? { ...worn, beard: false, hair: worn.hair === GREY ? '#5a3a1e' : worn.hair } : worn;
  /** A car in both hands, standing or on the run. */
  const sits = pose === 'sit' || pose === 'mark';
  const holds = pose === 'hold' || pose === 'haul';
  const runs = pose === 'run' || pose === 'haul';
  const k = scale;
  const part = (g: Parameters<Builder['part']>[0], c: string, px: number, py: number, pz: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0): void => {
    b.part(g, c, px * k, py * k, pz * k, sx * k, sy * k, sz * k, rx, ry, rz);
  };
  const link = (g: Parameters<Builder['link']>[0], c: string, a: readonly number[], e: readonly number[], r: number, d = r): void => {
    b.link(g, c, (a[0] ?? 0) * k, (a[1] ?? 0) * k, (a[2] ?? 0) * k, (e[0] ?? 0) * k, (e[1] ?? 0) * k, (e[2] ?? 0) * k, r * k, d * k);
  };
  const shoe = '#1b1a19';
  const own = habits(look);
  const { stout, woman } = own;
  const long = own.long && !woman;
  /** Arms and legs next to those of the men the rings were drawn for. */
  const slim = woman ? 0.87 : 1;
  const across = woman ? 0.158 : 0.178;
  /** A child's head is large for its body. */
  const big = child ? 1.2 : 1;
  /** Nobody waits at attention: the weight is on one leg, the hips lean over it and the other knee gives. */
  const waits = pose === 'stand';
  const stance = waits ? own.stance : null;
  const sway = waits ? own.leg * 0.028 : 0;
  // In the cold everybody wears long trousers, a padded jacket, gloves, a scarf and a woolly hat.
  const { cold } = s;
  const shorts = own.shorts && !cold;
  const sleeves = own.sleeves || cold;
  const padded = cold ? 0.02 : 0;
  const sides = s.rod.parameters.radialSegments;
  /** Rings given as x, y, z, half width and half depth. */
  const skin = (c: THREE.ColorRepresentation, rings: readonly (readonly [number, number, number, number, number])[]): void => {
    b.loft(c, sides, rings.map(([px, py, pz, rx, rz]) => [px * k, py * k, pz * k, rx * k, rz * k] as const));
  };
  const limb = (c: string, from: readonly number[], joint: readonly number[], to: readonly number[], rings: readonly Ring[]): void =>
    skin(c, rings.map(([t, rx, rz]) => {
      const [a, e, u] = t <= 1 ? [from, joint, t] : [joint, to, t - 1];
      const mix = (i: number): number => (a[i] ?? 0) + ((e[i] ?? 0) - (a[i] ?? 0)) * u;
      return [mix(0), mix(1), mix(2), rx * slim, rz * slim] as const;
    }));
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
  const hipY = reach ? 0.84 : pose === 'kneel' ? 0.52 : sits ? 0.55 : runs ? Math.max(0.85, 0.09 + Math.max(drop(swing(1)), drop(swing(-1)))) : 0.93;
  const chestY = hipY + (reach ? 0.16 : pose === 'kneel' ? 0.38 : 0.47);
  const lean = reach ? 0.5 : runs ? 0.1 : pose === 'kneel' ? 0.36 : sits ? -0.04 : 0;

  for (const side of [1, -1]) {
    let knee: number[] = [side * 0.11, 0.5, 0.01];
    let ankle: number[] = [side * 0.12, 0.09, 0];
    /** How far the toes point down. */
    let toes = 0;
    if (waits && side === own.leg) {
      knee = [side * 0.112, 0.5, -0.01];
      ankle = [side * 0.1, 0.09, -0.015];
    } else if (waits) {
      knee = [side * 0.13, 0.5, 0.075];
      ankle = [side * 0.17, 0.09, 0.05];
    } else if (sits) {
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
    } else if (runs) {
      const [thigh, shin] = swing(side);
      knee = [side * 0.1, hipY - THIGH * Math.cos(thigh), THIGH * Math.sin(thigh)];
      ankle = [side * 0.1, (knee[1] ?? 0) - SHIN * Math.cos(shin), (knee[2] ?? 0) + SHIN * Math.sin(shin)];
      toes = Math.max(0, -shin * 0.8 - 0.1);
    }
    const hip = [side * 0.088 + sway, hipY - 0.01, 0];
    limb(look.pants, hip, knee, ankle, shorts ? SHORTS : LEG);
    if (shorts) limb(look.skin, hip, knee, ankle, CALF);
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
  skin(look.pants, ([[0.04, 0.14, 0.1], [-0.02, 0.156, 0.116], [-0.075, 0.15, 0.112], [-0.115, 0.1, 0.08], [-0.135, 0.03, 0.03]] as const).map(([dy, rx, rz]) => [sway, hipY + dy, 0, rx * (woman ? 1.04 : 1), rz] as const));
  /** Rings round the back at a distance up from the hips, `more` wider than the shirt. */
  const back = Math.hypot(chestY - hipY, lean);
  const round = ([up, rx, rz, belly]: readonly [number, number, number, number], more = 0): readonly [number, number, number, number, number] => {
    const t = up / 0.47;
    const bust = woman ? 0.014 * Math.max(0, 1 - Math.abs(up - 0.33) / 0.11) : 0;
    const wide = woman ? waisted(up) : 1;
    return [sway * (1 - clamp01(t)), hipY + t * (chestY - hipY), t * lean + belly * stout * 0.5 + bust, rx * wide + belly * stout * 0.8 + more, rz * (wide + 1) * 0.5 + bust + belly * stout + more];
  };
  skin(look.shirt, TORSO.map((r) => round(r, padded)));
  // A collar in a darker shade.
  skin(new THREE.Color(look.shirt).multiplyScalar(0.6), [round([0.528, 0.092, 0.07, 0]), round([0.556, 0.071, 0.066, 0]), round([0.566, 0.055, 0.053, 0])]);
  if (cold) skin(look.cap ?? look.pants, [round([0.5, 0.1, 0.085, 0]), round([0.53, 0.108, 0.098, 0]), round([0.575, 0.096, 0.09, 0]), round([0.6, 0.07, 0.066, 0])]);
  if (look.vest) {
    skin(look.vest, TORSO.slice(1, 10).map((r) => round(r, 0.011 + padded)));
    // The band leans with the back.
    skin('#d9dde0', [round([0.19, 0.154, 0.112, 0.04], 0.01 + padded), round([0.195, 0.154, 0.112, 0.04], 0.017 + padded), round([0.235, 0.158, 0.114, 0.032], 0.017 + padded), round([0.24, 0.158, 0.114, 0.032], 0.01 + padded)]);
    // Two bands up the front and down the back, and the zip between them.
    const stripe = (c: string, across: number, wide: number, face: 1 | -1, rings: typeof TORSO | readonly (typeof TORSO)[number][]): void =>
      skin(c, rings.map((r) => {
        const [mx, my, mz, rx, rz] = round(r, 0.013 + padded);
        return [mx + across, my, mz + face * rz * Math.sqrt(Math.max(0, 1 - (across / rx) ** 2)), wide, 0.005] as const;
      }));
    for (const face of [1, -1] as const) for (const side of [1, -1]) stripe('#d9dde0', side * 0.082, 0.017, face, TORSO.slice(1, 9));
    stripe('#2a2d33', 0, 0.004, 1, TORSO.slice(1, 10));
  }
  const headY = chestY + (reach ? 0.15 : 0.25);
  const neckZ = reach || pose === 'kneel' ? lean + 0.1 : lean * 1.35;
  const up = back > 0 ? lean / back : 0;
  link(s.rod, look.skin, [0, chestY + 0.05, lean + 0.05 * up], [0, headY - 0.08, neckZ - 0.006], 0.052);
  // The head has a frame of its own, as it looks where it likes.
  const headZ = 0;
  b.frame(x + Math.sin(yaw) * neckZ * k, y, z + Math.cos(yaw) * neckZ * k, yaw + (waits ? own.turn : 0));
  const chin = headY - 0.12;
  /** Everything on the head grows from the chin. */
  const head = (g: Parameters<Builder['part']>[0], c: string, px: number, py: number, pz: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0): void =>
    part(g, c, px * big, chin + (py - chin) * big, pz * big, sx * big, sy * big, sz * big, rx, ry, rz);
  const shell = (rings: readonly (readonly [number, number, number, number])[]): (readonly [number, number, number, number, number])[] =>
    rings.map(([h, d, rx, rz]) => [0, chin + (h + 0.12) * big, (headZ + d) * big, rx * big, rz * big] as const);
  skin(look.skin, shell(HEAD));
  if (cold) {
    const wool = look.cap ?? look.shirt;
    head(s.dome, wool, 0, headY + 0.026, headZ - 0.006, 0.092, 0.118, 0.114, -0.12);
    skin(new THREE.Color(wool).multiplyScalar(0.7), shell([[0.012, -0.004, 0.09, 0.11], [0.014, -0.004, 0.097, 0.118], [0.05, -0.008, 0.097, 0.118], [0.054, -0.008, 0.088, 0.108]]));
    head(s.ball, '#ece7dc', 0, headY + 0.15, headZ - 0.026, 0.034, 0.034, 0.034);
  } else head(s.dome, look.cap ?? look.hair, 0, headY + 0.03, headZ - 0.008, 0.086, 0.1, 0.108, look.cap ? -0.1 : -0.24);
  if (look.cap && !cold) head(s.ball, look.cap, 0, headY + 0.046, headZ + 0.112, 0.07, 0.007, 0.075, 0.14);
  head(s.ball, look.hair, 0, headY + 0.004, headZ - 0.034, 0.08, 0.086, 0.076);
  if (long) head(s.ball, look.hair, 0, headY - 0.07, headZ - 0.058, 0.07, 0.1, 0.046);
  if (woman) {
    const { hairdo } = own;
    if (hairdo === 'ponytail') {
      head(s.bead, look.hair, 0, headY + 0.03, headZ - 0.118, 0.026, 0.026, 0.028);
      head(s.ball, look.hair, 0, headY - 0.07, headZ - 0.145, 0.03, 0.105, 0.028, 0.16);
    } else if (hairdo === 'bun') head(s.ball, look.hair, 0, headY + (look.cap || cold ? -0.03 : 0.1), headZ - 0.09, 0.045, 0.043, 0.043);
    else if (hairdo === 'curls' && !look.cap && !cold) head(s.ball, look.hair, 0, headY + 0.045, headZ - 0.026, 0.126, 0.12, 0.122);
    else if (hairdo === 'loose') skin(look.hair, shell([[0.03, -0.03, 0.084, 0.082], [-0.06, -0.044, 0.094, 0.07], [-0.15, -0.056, 0.098, 0.052], [-0.24, -0.064, 0.09, 0.036], [-0.27, -0.066, 0.05, 0.02]]));
    else skin(look.hair, shell([[0.03, -0.028, 0.084, 0.084], [-0.05, -0.034, 0.094, 0.08], [-0.108, -0.036, 0.096, 0.076], [-0.122, -0.036, 0.07, 0.056]]));
  }
  // A face, so nobody at the pit wall is a mannequin: nose, ears, brows and eyes or sunglasses.
  const face = headZ + 0.09;
  head(s.bead, look.skin, 0, headY - 0.02, face + 0.009, 0.013, 0.022, 0.019, -0.25);
  if (look.beard && !woman) skin(look.hair, shell(BEARD));
  head(s.box, '#7d4436', 0, headY - 0.064, face - (look.beard && !woman ? -0.001 : 0.006), 0.038, 0.007, 0.012);
  if (look.shades) head(s.box, '#111317', 0, headY + 0.012, face - 0.004, 0.128, 0.03, 0.026);
  for (const side of [1, -1]) {
    head(s.bead, look.skin, side * 0.078, headY - 0.006, headZ - 0.004, 0.011, 0.028, 0.018);
    if (look.shades) continue;
    head(s.bead, '#f1ede4', side * 0.031, headY + 0.01, face - 0.002, 0.0135, 0.008, 0.008);
    head(s.bead, '#231a14', side * 0.031, headY + 0.01, face + 0.004, 0.0065, 0.0075, 0.005);
    head(s.box, look.hair, side * 0.032, headY + 0.03, face - 0.001, 0.03, 0.006, 0.012, 0, side * 0.3);
  }
  b.frame(x, y, z, yaw);

  for (const side of [1, -1]) {
    const raised = pose === 'win' || (pose === 'cheer' && side > 0) ? 0.025 : 0;
    const shoulder = [side * across, chestY - 0.034 + raised, lean];
    let elbow = [side * 0.27, chestY - 0.3, lean];
    let hand = [side * 0.28, chestY - 0.56, lean + 0.04];
    if (stance === 'hips') {
      elbow = [side * 0.36, chestY - 0.22, -0.06];
      hand = [side * 0.185 + sway, hipY + 0.05, 0.05];
    } else if (stance === 'folded') {
      elbow = [side * 0.25, chestY - 0.25, 0.09];
      hand = side > 0 ? [0.0, chestY - 0.17, 0.2] : [-0.02, chestY - 0.225, 0.165];
    } else if (stance === 'behind') {
      elbow = [side * 0.275, chestY - 0.27, -0.07];
      hand = [side * 0.06 + sway, hipY + 0.02, -0.17];
    } else if (stance === 'pocket' && side === own.leg) {
      elbow = [side * 0.285, chestY - 0.27, -0.07];
      hand = [side * 0.175 + sway, hipY - 0.03, 0.05];
    } else if (waits) {
      elbow = [side * 0.25, chestY - 0.29, -0.02];
      hand = [side * 0.255 + sway * 0.5, chestY - 0.54, 0.06];
    }
    if (pose === 'drive') {
      elbow = [side * 0.24, chestY - 0.27, 0.06];
      hand = [side * 0.1, chestY - 0.29, 0.27];
    } else if (pose === 'cheer' && side > 0) {
      const sway = 0.12 * Math.sin(phase * Math.PI * 2);
      elbow = [0.36 + sway * 0.4, chestY + 0.16, 0];
      hand = [0.33 + sway, chestY + 0.45, 0.04];
    } else if (holds) {
      elbow = [side * 0.26, chestY - 0.27, lean + 0.06];
      hand = [side * 0.17, HELD_AT + hipY - 0.93, lean + 0.3];
    } else if (pose === 'run') {
      const arm = -0.8 * Math.sin(cycle(side));
      elbow = [side * 0.27, chestY - 0.27 * Math.cos(arm), lean + 0.27 * Math.sin(arm)];
      hand = [side * 0.21, (elbow[1] ?? 0) + 0.06 + 0.1 * arm, (elbow[2] ?? 0) + 0.23];
    } else if (pose === 'win') {
      // Both hands on the cup, high over the head.
      const lift = cupLift(phase);
      elbow = [side * 0.33, chestY + 0.17 + lift * 0.6, 0.09];
      hand = [side * 0.1, chestY + 0.41 + lift, 0.14];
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
    } else if (pose === 'shelter' && side > 0) {
      elbow = [0.25, chestY - 0.28, 0.05];
      hand = [STICK[0][0], chestY - 0.15, STICK[0][2]];
    } else if (pose === 'mark' && side < 0) {
      elbow = [-0.27, chestY + 0.02, 0.17];
      hand = [...CARD_HAND];
    } else if (sits) {
      elbow = [side * 0.25, chestY - 0.29, 0.05];
      hand = [side * 0.14, hipY + 0.1, 0.28];
    }
    part(s.ball, look.shirt, shoulder[0] ?? 0, shoulder[1] ?? 0, shoulder[2] ?? 0, 0.058 * slim, 0.056 * slim, 0.062 * slim);
    limb(look.shirt, shoulder, elbow, hand, cold ? PADDED_SLEEVE : sleeves ? LONG_SLEEVE : SLEEVE);
    if (!sleeves) limb(look.skin, shoulder, elbow, hand, ARM);
    const glove = cold ? '#2a2d33' : look.skin;
    limb(glove, shoulder, elbow, hand, HAND);
    // The thumbs point to each other.
    part(s.bead, glove, (hand[0] ?? 0) - side * 0.034, (hand[1] ?? 0) + 0.004, (hand[2] ?? 0) + 0.014, 0.014, 0.026, 0.013, 0, 0, side * 0.5);
  }

  if (pose === 'shelter') link(s.rod, '#2a2c30', STICK[0], STICK[1], 0.009);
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

/** Somebody far up in the stands, whose hands and shoes nobody can make out: a twentieth of the work of a `figure`. */
export const remoteFigure = (b: Builder, s: Shapes, x: number, y: number, z: number, yaw: number, look: Look, pose: 'sit' | 'cheer', scale: number, phase: number): void => {
  b.frame(x, y, z, yaw);
  const k = scale;
  const hip = pose === 'sit' ? 0.55 : 0.93;
  const ring = (up: number, rx: number, rz: number, ahead = 0): readonly [number, number, number, number, number] => [0, (hip + up) * k, ahead * k, rx * k, rz * k];
  b.loft(look.shirt, 6, [ring(-0.06, 0.16, 0.11), ring(0.2, 0.155, 0.112), ring(0.42, 0.185, 0.115), ring(0.54, 0.07, 0.06)]);
  for (const side of [-1, 1]) {
    if (pose === 'sit') b.link(s.box, look.pants, side * 0.1 * k, 0.55 * k, 0, side * 0.12 * k, 0.55 * k, 0.44 * k, 0.13 * k);
    else b.link(s.box, look.pants, side * 0.1 * k, 0.9 * k, 0, side * 0.12 * k, 0.04 * k, 0, 0.12 * k);
    // Up go the arms, some straight and some half way.
    const [hx, hy, hz] = pose === 'sit' ? [0.13, 0.08, 0.3] : [0.24 + phase * 0.12, 0.95 - phase * 0.25, 0.12];
    b.link(s.box, look.shirt, side * 0.2 * k, (hip + 0.43) * k, 0, side * hx * k, (hip + hy) * k, hz * k, 0.07 * k);
  }
  const head = (hip + 0.72) * k;
  b.part(s.bead, look.skin, 0, head, 0.012 * k, 0.078 * k, 0.112 * k, 0.09 * k);
  b.part(s.bead, look.cap ?? look.hair, 0, head + 0.03 * k, -0.018 * k, 0.088 * k, 0.1 * k, 0.092 * k);
};
