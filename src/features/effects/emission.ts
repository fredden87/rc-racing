/** How much each surface throws up, marks and dirties. Pure numbers, no rendering. */
import type { Surface, SurfaceId } from '@/features/surfaces';
import type { ContactKind } from '@/features/vehicle-dynamics';
import { clamp01 } from '@/shared';
import type { ParticleKind } from './particles';

export interface SurfaceSpray {
  /** 0..1 fine dust. */
  readonly dust: number;
  /** 0..1 grains and clods. */
  readonly grain: number;
  /** 0..1 grass clippings. */
  readonly clip: number;
  /** How fast a body gets dirty, per metre driven. */
  readonly dirt: number;
  /** What a tyre mark multiplies the ground by, per channel. */
  readonly tint: readonly [number, number, number];
  /** Mark left by a tyre that only rolls, 0..1. Hard surfaces only mark when it slides. */
  readonly scuff: number;
  /** Extra mark when sliding, 0..1. */
  readonly skid: number;
}

export const SPRAY: Readonly<Record<SurfaceId, SurfaceSpray>> = {
  clay: { dust: 0.5, grain: 0.25, clip: 0, dirt: 1 / 1600, tint: [0.55, 0.5, 0.48], scuff: 0.2, skid: 0.45 },
  dirt: { dust: 1, grain: 0.8, clip: 0, dirt: 1 / 550, tint: [0.58, 0.55, 0.52], scuff: 0.45, skid: 0.4 },
  grass: { dust: 0.1, grain: 0.12, clip: 1, dirt: 1 / 1500, tint: [0.66, 0.74, 0.5], scuff: 0.25, skid: 0.45 },
  carpet: { dust: 0, grain: 0, clip: 0, dirt: 0, tint: [0.3, 0.3, 0.32], scuff: 0, skid: 0.5 },
  asphalt: { dust: 0.05, grain: 0.03, clip: 0, dirt: 1 / 7000, tint: [0.22, 0.22, 0.23], scuff: 0, skid: 0.75 },
  sand: { dust: 0.85, grain: 1, clip: 0, dirt: 1 / 500, tint: [0.68, 0.64, 0.6], scuff: 0.55, skid: 0.35 },
  gravel: { dust: 0.55, grain: 1, clip: 0, dirt: 1 / 1100, tint: [0.66, 0.64, 0.62], scuff: 0.35, skid: 0.35 },
  wood: { dust: 0.03, grain: 0, clip: 0, dirt: 0, tint: [0.45, 0.4, 0.38], scuff: 0, skid: 0.4 },
  turf: { dust: 0.12, grain: 0.35, clip: 0, dirt: 1 / 6000, tint: [0.6, 0.62, 0.66], scuff: 0.08, skid: 0.35 },
  snow: { dust: 0.5, grain: 0.7, clip: 0, dirt: 1 / 2400, tint: [0.6, 0.67, 0.76], scuff: 0.55, skid: 0.3 },
  ice: { dust: 0.12, grain: 0.1, clip: 0, dirt: 0, tint: [1.25, 1.2, 1.12], scuff: 0, skid: 0.4 },
  powder: { dust: 1, grain: 1, clip: 0, dirt: 1 / 900, tint: [0.58, 0.65, 0.75], scuff: 0.7, skid: 0.15 },
  rock: { dust: 0.16, grain: 0.15, clip: 0, dirt: 1 / 3000, tint: [0.72, 0.56, 0.4], scuff: 0.3, skid: 0.5 },
};

/** After rain the tyres throw water and mud: 0..1 mist and drops, and how much of both is clean water. */
const WET: Readonly<Record<SurfaceId, { readonly mist: number; readonly drops: number; readonly clean: number }>> = {
  clay: { mist: 0.35, drops: 0.7, clean: 0.35 },
  dirt: { mist: 0.3, drops: 0.9, clean: 0.25 },
  grass: { mist: 0.4, drops: 0.5, clean: 0.85 },
  carpet: { mist: 0, drops: 0, clean: 1 },
  asphalt: { mist: 0.95, drops: 0.55, clean: 0.9 },
  sand: { mist: 0.12, drops: 0.8, clean: 0.15 },
  gravel: { mist: 0.45, drops: 0.8, clean: 0.5 },
  wood: { mist: 0.6, drops: 0.4, clean: 0.95 },
  turf: { mist: 0.7, drops: 0.6, clean: 0.95 },
  snow: { mist: 0, drops: 0, clean: 1 },
  ice: { mist: 0, drops: 0, clean: 1 },
  powder: { mist: 0, drops: 0, clean: 1 },
  rock: { mist: 0.6, drops: 0.7, clean: 0.7 },
};
const WATER = [0.62, 0.66, 0.7] as const;

export interface Throw extends SurfaceSpray {
  /** Colour of what flies. */
  readonly colour: readonly [number, number, number];
}

/** What tyres throw up from a surface dry or soaked. */
export const throwOf = (surface: Surface, wet: boolean): Throw => {
  const dry = SPRAY[surface.id];
  if (!wet) return { ...dry, colour: surface.dust };
  const { mist, drops, clean } = WET[surface.id];
  // Soaked ground is darker than its dust.
  const mix = (i: 0 | 1 | 2): number => surface.dust[i] * 0.6 * (1 - clean) + WATER[i] * clean;
  return {
    ...dry,
    dust: mist,
    grain: drops,
    clip: dry.clip * 0.5,
    dirt: dry.dirt * 1.7,
    // Water washes the rubber off hard ground; soft ground takes a deeper rut.
    skid: dry.skid * (dry.scuff > 0 ? 1 : 0.3),
    scuff: Math.min(0.6, dry.scuff * 1.5),
    colour: [mix(0), mix(1), mix(2)],
  };
};

/** Particles per second of one wheel at full tilt, before the surface's own share. */
export const DUST_RATE = 34;
export const GRAIN_RATE = 46;
export const CLIP_RATE = 26;

/** 0..1 how hard one wheel throws: from rolling fast and, much more, from spinning or sliding. */
export const throwing = (speed: number, slideSpeed: number, load: number): number => {
  if (load <= 0) return 0;
  const roll = clamp01((speed - 1.2) / 11);
  const slide = clamp01((slideSpeed - 0.5) / 4);
  return Math.min(1, roll * 0.5 + slide * 0.9) * Math.min(1, 0.35 + load / 5);
};

/** The same on wet ground, where a tyre that only rolls throws water too. */
export const splashing = (speed: number, slideSpeed: number, load: number): number =>
  load <= 0 ? 0 : Math.max(throwing(speed, slideSpeed, load), clamp01((speed - 1) / 9) * 0.65);

/** 0..1 darkness of the mark one wheel leaves. */
export const markStrength = (spray: SurfaceSpray, speed: number, slip: number, slideSpeed: number): number => {
  const sliding = clamp01((slip - 0.9) / 1.6) * clamp01(slideSpeed / 2);
  return Math.min(0.85, (speed > 0.3 ? spray.scuff : 0) + spray.skid * sliding);
};

/** 0..1 smoke off one hard tyre that slides over dry, hard ground: nothing from a chirp, all of it in a full drift. */
export const tyreSmoke = (spray: SurfaceSpray, slideSpeed: number, load: number): number =>
  load <= 0 || spray.scuff > 0 ? 0 : clamp01((slideSpeed - 0.9) / 2) * spray.skid;

/** Dirt on a body after driving `metres` more on a surface. A clean shell loses its shine in the first lap, a dirty one changes little. */
export const dirtAfter = (amount: number, spray: SurfaceSpray, metres: number): number => clamp01(amount + spray.dirt * metres * (2 - 1.4 * amount));

/** Smoke puffs per second from a nitro exhaust: thick on the starter and at idle, thin on the pipe. */
export const smokeRate = (running: boolean, starting: boolean, rpm: number, rpmMax: number, throttle: number): number => {
  if (starting) return 34;
  if (!running) return 0;
  const low = 1 - clamp01(rpm / rpmMax);
  return 5 + 20 * low * low + 10 * clamp01(throttle) * low;
};

/** Turns a rate into whole particles, carrying the rest to the next frame in `carry[slot]`. */
export const due = (carry: Float32Array, slot: number, amount: number): number => {
  const total = (carry[slot] ?? 0) + amount;
  const whole = Math.floor(total);
  carry[slot] = total - whole;
  return whole;
};

const kind = (k: ParticleKind): ParticleKind => k;

/** Fine dust hanging in the air: it starts as big as a wheel and spreads into a thin cloud. */
export const DUST = kind({ life: [0.6, 1.5], size: [0.045, 0.23], alpha: 0.34, drag: 3.2, gravity: -0.05, bounce: 0, aspect: 1, spin: 0.8 });
/** Water off a wet tyre: a fine plume that stands behind the wheel for a moment and falls. */
export const MIST = kind({ life: [0.16, 0.42], size: [0.022, 0.13], alpha: 0.21, drag: 2.6, gravity: 1.2, bounce: 0, aspect: 1, spin: 1 });
/** How many more puffs of it than of dust. */
export const MIST_SHARE = 3.2;
export const GRAIN = kind({ life: [0.25, 0.65], size: [0.008, 0.007], alpha: 1, drag: 0.8, gravity: 9.81, bounce: 0.25, aspect: 1.2, spin: 12 });
export const CLIPPING = kind({ life: [0.4, 0.9], size: [0.007, 0.007], alpha: 1, drag: 2.5, gravity: 5, bounce: 0.05, aspect: 3.4, spin: 16 });
export const DEBRIS = kind({ life: [0.5, 1.1], size: [0.009, 0.008], alpha: 1, drag: 0.6, gravity: 9.81, bounce: 0.35, aspect: 1.8, spin: 18 });
export const SMOKE = kind({ life: [0.45, 1], size: [0.014, 0.11], alpha: 0.24, drag: 3.6, gravity: -0.22, bounce: 0, aspect: 1, spin: 1.5 });
/** Off the plastic tyres of a drift car: it stays behind and hangs over the bend for a while. */
export const TYRE_SMOKE = kind({ life: [0.9, 2.1], size: [0.045, 0.38], alpha: 0.26, drag: 2.6, gravity: -0.12, bounce: 0, aspect: 1, spin: 0.7 });
/** Puffs of it per second and wheel. */
export const TYRE_SMOKE_RATE = 42;
export const SPARK = kind({ life: [0.1, 0.32], size: [0.005, 0.002], alpha: 1, drag: 1.4, gravity: 9.81, bounce: 0.45, aspect: 7, spin: 0 });

/** How much of a scrape a knock leaves on the shell, 0..1. The ground is rougher than a board, and shells flex when they meet. */
export const wearOf = (kind: ContactKind, speed: number): number =>
  kind === 'landing' ? 0 : clamp01((speed - 0.9) * 0.08) * (kind === 'ground' ? 1 : kind === 'wall' ? 0.7 : 0.35);
