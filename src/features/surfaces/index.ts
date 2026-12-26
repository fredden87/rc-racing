/** Ground materials and tyre compounds: how much they grip, drag, and throw around. Pure data. */
import { clamp01 } from '@/shared';

export type SurfaceId = 'clay' | 'dirt' | 'grass' | 'carpet' | 'asphalt' | 'sand' | 'gravel' | 'wood' | 'turf' | 'snow' | 'ice' | 'powder' | 'rock';

export interface Surface {
  readonly id: SurfaceId;
  readonly name: string;
  /** Peak friction coefficient on the ideal tyre. */
  readonly grip: number;
  /** Friction kept when sliding, as a fraction of the peak. Low = snappy, high = driftable. */
  readonly slide: number;
  /** Slip angle in radians at which the tyre peaks. */
  readonly peakSlip: number;
  /** Rolling resistance as a fraction of wheel load. */
  readonly rolling: number;
  /** Height of the baked-in bumps in metres. */
  readonly bumps: number;
  /** Loose material thrown up by the tyres, 0..1. */
  readonly loose: number;
  /** Linear RGB of dust, spray and dirt that sticks to bodies. */
  readonly dust: readonly [number, number, number];
}

const s = (v: Surface): Surface => v;

/** Index in this list is the surface number stored in height grids. */
export const SURFACES: readonly Surface[] = [
  s({ id: 'clay', name: 'Packed clay', grip: 1.56, slide: 0.84, peakSlip: 0.15, rolling: 0.022, bumps: 0.0025, loose: 0.35, dust: [0.42, 0.22, 0.12] }),
  s({ id: 'dirt', name: 'Loose dirt', grip: 1.18, slide: 0.88, peakSlip: 0.22, rolling: 0.04, bumps: 0.006, loose: 0.8, dust: [0.36, 0.23, 0.13] }),
  s({ id: 'grass', name: 'Grass', grip: 0.96, slide: 0.86, peakSlip: 0.24, rolling: 0.09, bumps: 0.009, loose: 0.3, dust: [0.2, 0.24, 0.08] }),
  s({ id: 'carpet', name: 'Racing carpet', grip: 1.92, slide: 0.8, peakSlip: 0.12, rolling: 0.02, bumps: 0, loose: 0, dust: [0.3, 0.3, 0.3] }),
  s({ id: 'asphalt', name: 'Asphalt', grip: 1.74, slide: 0.8, peakSlip: 0.12, rolling: 0.015, bumps: 0.0008, loose: 0.08, dust: [0.35, 0.33, 0.31] }),
  s({ id: 'sand', name: 'Sand', grip: 1.03, slide: 0.92, peakSlip: 0.28, rolling: 0.075, bumps: 0.008, loose: 1, dust: [0.62, 0.48, 0.3] }),
  s({ id: 'gravel', name: 'Gravel', grip: 1.13, slide: 0.88, peakSlip: 0.24, rolling: 0.05, bumps: 0.007, loose: 0.75, dust: [0.45, 0.42, 0.37] }),
  s({ id: 'wood', name: 'Plywood', grip: 1.38, slide: 0.84, peakSlip: 0.15, rolling: 0.016, bumps: 0, loose: 0, dust: [0.45, 0.33, 0.2] }),
  s({ id: 'turf', name: 'Artificial turf', grip: 1.78, slide: 0.83, peakSlip: 0.14, rolling: 0.034, bumps: 0.0012, loose: 0.1, dust: [0.42, 0.37, 0.28] }),
  s({ id: 'snow', name: 'Rolled snow', grip: 1.03, slide: 0.92, peakSlip: 0.26, rolling: 0.034, bumps: 0.0055, loose: 0.6, dust: [0.84, 0.89, 0.96] }),
  s({ id: 'ice', name: 'Ice', grip: 0.67, slide: 0.86, peakSlip: 0.16, rolling: 0.014, bumps: 0.0006, loose: 0.05, dust: [0.8, 0.88, 0.96] }),
  s({ id: 'powder', name: 'Deep snow', grip: 0.86, slide: 0.94, peakSlip: 0.32, rolling: 0.12, bumps: 0.009, loose: 1, dust: [0.88, 0.92, 0.98] }),
  s({ id: 'rock', name: 'Sandstone', grip: 1.5, slide: 0.86, peakSlip: 0.16, rolling: 0.03, bumps: 0, loose: 0.12, dust: [0.55, 0.4, 0.27] }),
];

export const surfaceIndex = (id: SurfaceId): number => SURFACES.findIndex((x) => x.id === id);

export const surfaceAt = (index: number): Surface => {
  const v = SURFACES[index];
  if (!v) throw new Error(`unknown surface ${index}`);
  return v;
};

export type TireId = 'pin' | 'block' | 'slick';

export interface Tire {
  readonly id: TireId;
  readonly name: string;
  readonly note: string;
  readonly grip: Readonly<Record<SurfaceId, number>>;
}

export const TIRES: readonly Tire[] = [
  {
    id: 'pin',
    name: 'Mini pin',
    note: 'Short dense pins. Best on packed clay, carpet and turf.',
    grip: { clay: 1, dirt: 0.93, grass: 0.93, carpet: 1, asphalt: 0.84, sand: 0.88, gravel: 0.9, wood: 1, turf: 1, snow: 0.98, ice: 1.02, powder: 0.9, rock: 0.94 },
  },
  {
    id: 'block',
    name: 'Step block',
    note: 'Tall open blocks that dig in. Best on dirt, grass, sand, gravel and snow.',
    grip: { clay: 0.92, dirt: 1.05, grass: 1.1, carpet: 0.84, asphalt: 0.8, sand: 1.12, gravel: 1.08, wood: 0.93, turf: 0.91, snow: 1.08, ice: 0.94, powder: 1.12, rock: 1 },
  },
  {
    id: 'slick',
    name: 'Slick',
    note: 'Smooth soft rubber. Best on asphalt, useless in the loose.',
    grip: { clay: 0.88, dirt: 0.68, grass: 0.62, carpet: 0.98, asphalt: 1.1, sand: 0.6, gravel: 0.64, wood: 1.02, turf: 0.79, snow: 0.62, ice: 0.8, powder: 0.56, rock: 0.96 },
  },
];

export const tireById = (id: TireId): Tire => {
  const t = TIRES.find((x) => x.id === id);
  if (!t) throw new Error(`unknown tire ${id}`);
  return t;
};

/** Dry, raced on after rain, the sun coming out over a soaked track, or a shower in mid-race. In the cold a shower is snow. */
export const WEATHER_KINDS = ['dry', 'wet', 'drying', 'shower'] as const;
export type Weather = (typeof WEATHER_KINDS)[number];

/** The share of a race after which a drying track is dry. */
const DRY_BY = 0.85;
/** The share of a race after which a shower wets the track, and how long it takes to soak it. */
const RAIN_FROM = 0.32;
const SOAKED_AFTER = 0.3;

/** 0..1 how much water lies on the track after this share of the race. */
export const wetnessAt = (weather: Weather, share: number): number => {
  if (weather === 'drying') return clamp01(1 - share / DRY_BY);
  if (weather === 'shower') return clamp01((share - RAIN_FROM) / SOAKED_AFTER);
  return weather === 'wet' ? 1 : 0;
};

/** The weather of the heat before a race: the change comes with the main. */
export const beforeTheChange = (weather: Weather): Weather => (weather === 'drying' ? 'wet' : weather === 'shower' ? 'dry' : weather);

/** 0..1 how hard it rains after this share of the race: the first drops fall a little before the ground gives in. */
export const rainAt = (weather: Weather, share: number): number => (weather === 'shower' ? clamp01((share - RAIN_FROM) / 0.08 + 0.4) : 0);

/** The water where the tyres roll: the line the cars take, `onLine` 1, dries first and gets wet last. */
export const underTyres = (wetness: number, onLine: number): number => clamp01(wetness - (1 - wetness) * onLine);

/** What a plan for the whole race reckons with: the water on the line at the average. */
const RECKONED: Readonly<Record<Weather, number>> = { dry: 0, wet: 1, drying: DRY_BY / 4, shower: 1 - RAIN_FROM - SOAKED_AFTER * 0.75 };

/**
 * What a soaking leaves of a tyre's grip. Water lifts a slick off anything hard, open blocks push it aside,
 * and wet sand packs down and holds better than dry. Where it snows instead, this is what fresh snow does: it hides the polished line.
 */
const WET: Readonly<Record<TireId, Readonly<Record<SurfaceId, number>>>> = {
  pin: { clay: 0.8, dirt: 0.86, grass: 0.82, carpet: 1, asphalt: 0.93, sand: 1.12, gravel: 0.97, wood: 0.7, turf: 0.9, snow: 0.86, ice: 0.92, powder: 0.95, rock: 0.78 },
  block: { clay: 0.92, dirt: 0.93, grass: 0.92, carpet: 1, asphalt: 0.9, sand: 1.14, gravel: 1, wood: 0.72, turf: 0.93, snow: 0.92, ice: 0.97, powder: 0.98, rock: 0.84 },
  slick: { clay: 0.6, dirt: 0.68, grass: 0.62, carpet: 1, asphalt: 0.64, sand: 1.08, gravel: 0.9, wood: 0.5, turf: 0.62, snow: 0.8, ice: 0.84, powder: 0.9, rock: 0.6 },
};

const gripIn = (tire: Tire, surface: SurfaceId, wetness: number): number => tire.grip[surface] * (1 + (WET[tire.id][surface] - 1) * wetness);

/** Grip of a tyre on a surface in this weather, taken over the race, or with this much water about. */
export const tireGrip = (tire: Tire, surface: SurfaceId, weather: Weather | number = 'dry'): number =>
  gripIn(tire, surface, typeof weather === 'number' ? weather : RECKONED[weather]);

/** Friction multiplier of a tyre, per surface index, with this much water about. Written into `out` if there is one. */
export const tireGripTable = (id: TireId, wetness = 0, out: Float32Array = new Float32Array(SURFACES.length)): Float32Array => {
  const t = tireById(id);
  for (let i = 0; i < SURFACES.length; i++) out[i] = gripIn(t, surfaceAt(i).id, wetness);
  return out;
};
