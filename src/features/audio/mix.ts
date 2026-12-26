/** The arithmetic of the mix: who is heard, how loud, from where, and what the venue sounds like. */
import type { SurfaceId } from '@/features/surfaces';
import type { TimeOfDay, VenueStyle } from '@/features/tracks';
import { indoors } from '@/features/tracks';
import { clamp } from '@/shared';

/** Opponents with a voice of their own; the player always has one. */
export const MAX_OPPONENT_VOICES = 4;

/** Slider position to gain: loudness is heard roughly as the square. */
export const sliderGain = (v: number): number => {
  const x = clamp(v, 0, 1);
  return x * x;
};

/** Gain of a car at a distance in metres. Gentle: from the stand the whole field must still be heard. */
export const attenuation = (distance: number): number => 1 / (1 + Math.max(0, distance - 1.2) * 0.24);

/** Pitch factor for a source that moves away at `radial` m/s. */
export const dopplerRatio = (radial: number): number => clamp(343 / (343 + radial), 0.88, 1.14);

/** Stereo position -1..1 of an offset, seen by a listener whose right-hand side is (rightX, rightZ). */
export const panOf = (dx: number, dz: number, rightX: number, rightZ: number): number =>
  clamp(((dx * rightX + dz * rightZ) / Math.max(1.4, Math.hypot(dx, dz))) * 0.85, -1, 1);

/** A voice that is already sounding counts as this much closer, so two cars side by side do not flap. */
const HOLD = 0.8;

/**
 * Marks which cars are heard: the player and the nearest `max` others. `audible` holds last frame's
 * choice on entry and the new one on return.
 */
export const chooseVoices = (
  distances: ArrayLike<number>,
  player: number | null,
  max: number,
  audible: boolean[],
): boolean[] => {
  const n = distances.length;
  const score = (i: number): number => (distances[i] ?? Infinity) - (audible[i] ? HOLD : 0);
  // Rank against last frame's choice before changing it.
  let chosen = 0;
  for (let i = 0; i < n; i++) {
    if (i === player) continue;
    let better = 0;
    const mine = score(i);
    for (let k = 0; k < n; k++) {
      if (k === i || k === player) continue;
      const theirs = score(k);
      if (theirs < mine || (theirs === mine && k < i)) better++;
    }
    if (better < max) chosen |= 1 << i;
  }
  for (let i = 0; i < n; i++) audible[i] = i === player || (chosen & (1 << i)) !== 0;
  return audible;
};

export interface TyreSound {
  /** Centre of the rolling noise in Hz at a slow pace. */
  readonly roll: number;
  readonly rollGain: number;
  /** Centre and sharpness of the noise of a sliding tyre. */
  readonly scrub: number;
  readonly scrubQ: number;
  readonly scrubGain: number;
  /** Loose material rattling against the body and wheel wells. */
  readonly grain: number;
}

export const TYRE_SOUNDS: Readonly<Record<SurfaceId, TyreSound>> = {
  clay: { roll: 620, rollGain: 0.5, scrub: 1100, scrubQ: 1.6, scrubGain: 0.55, grain: 0.15 },
  dirt: { roll: 480, rollGain: 0.65, scrub: 850, scrubQ: 0.8, scrubGain: 0.6, grain: 0.55 },
  grass: { roll: 1900, rollGain: 0.45, scrub: 3200, scrubQ: 0.7, scrubGain: 0.45, grain: 0 },
  carpet: { roll: 300, rollGain: 0.55, scrub: 700, scrubQ: 2.2, scrubGain: 0.3, grain: 0 },
  asphalt: { roll: 900, rollGain: 0.4, scrub: 1750, scrubQ: 7, scrubGain: 0.6, grain: 0.05 },
  sand: { roll: 380, rollGain: 0.7, scrub: 2600, scrubQ: 0.5, scrubGain: 0.6, grain: 0.35 },
  gravel: { roll: 1300, rollGain: 0.7, scrub: 2100, scrubQ: 0.7, scrubGain: 0.6, grain: 1 },
  wood: { roll: 210, rollGain: 0.8, scrub: 1300, scrubQ: 3, scrubGain: 0.4, grain: 0 },
  turf: { roll: 760, rollGain: 0.5, scrub: 1500, scrubQ: 1.2, scrubGain: 0.4, grain: 0.08 },
  snow: { roll: 430, rollGain: 0.6, scrub: 2300, scrubQ: 0.6, scrubGain: 0.5, grain: 0.12 },
  ice: { roll: 1500, rollGain: 0.3, scrub: 3400, scrubQ: 2.5, scrubGain: 0.35, grain: 0 },
  powder: { roll: 300, rollGain: 0.75, scrub: 1900, scrubQ: 0.5, scrubGain: 0.55, grain: 0.1 },
  rock: { roll: 900, rollGain: 0.4, scrub: 1500, scrubQ: 0.8, scrubGain: 0.7, grain: 0.3 },
};

/** How much of each background a venue has, 0..1, and how much the room rings. */
export interface AmbiencePlan {
  readonly birds: number;
  readonly wind: number;
  readonly sea: number;
  readonly fans: number;
  readonly crickets: number;
  readonly generator: number;
  readonly compressor: number;
  /** How many people watch: 1 is a full stand. */
  readonly crowd: number;
  /** Engines warming up in the pits. */
  readonly pitEngines: number;
  readonly reverb: number;
}

export const ambiencePlan = (venue: VenueStyle, time: TimeOfDay): AmbiencePlan => {
  const roofed = indoors(venue);
  const birdsByTime = { morning: 1, noon: 0.45, dusk: 0.3, night: 0 }[time];
  const crickets = roofed || venue === 'winter' ? 0 : { morning: 0, noon: 0, dusk: 0.7, night: 1 }[time];
  return {
    birds: roofed ? 0 : venue === 'beach' || venue === 'harbour' || venue === 'winter' || venue === 'rooftop' ? birdsByTime * 0.3 : venue === 'backyard' ? birdsByTime : birdsByTime * 0.7,
    wind: roofed ? 0 : venue === 'beach' ? 0.9 : venue === 'harbour' || venue === 'rooftop' ? 0.65 : venue === 'backyard' ? 0.25 : 0.45,
    sea: venue === 'beach' ? 1 : venue === 'harbour' ? 0.45 : 0,
    fans: roofed ? 1 : 0,
    crickets: venue === 'harbour' || venue === 'rooftop' ? 0 : venue === 'beach' ? crickets * 0.4 : crickets,
    generator: roofed || venue === 'backyard' || venue === 'pitch' ? 0 : venue === 'floodlit' ? 1 : 0.5,
    compressor: venue === 'backyard' ? 0 : 0.6,
    crowd: { pitch: 1, hall: 0.6, floodlit: 0.35, claypark: 0.3, harbour: 0.3, rooftop: 0.35, beach: 0.15, backyard: 0, winter: 0.3, arena: 1, fair: 0.8 }[venue],
    pitEngines: venue === 'backyard' || roofed ? 0.3 : 1,
    reverb: venue === 'arena' ? 0.44 : roofed ? 0.34 : 0.035,
  };
};
