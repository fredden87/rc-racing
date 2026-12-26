/** The camera of the photo mode: lens, framing and the size of the picture. No DOM here. */
import { clamp } from '@/shared';

export type PhotoFormat = 'wide' | 'classic' | 'square' | 'portrait' | 'phone';

/** Sizes of the saved picture in pixels. */
export const FORMATS: Readonly<Record<PhotoFormat, { readonly name: string; readonly width: number; readonly height: number }>> = {
  wide: { name: 'Wide 16:9', width: 3840, height: 2160 },
  classic: { name: 'Classic 3:2', width: 3600, height: 2400 },
  square: { name: 'Square', width: 2880, height: 2880 },
  portrait: { name: 'Portrait 4:5', width: 2560, height: 3200 },
  phone: { name: 'Phone 9:16', width: 2160, height: 3840 },
};
const ORDER = Object.keys(FORMATS) as readonly PhotoFormat[];
export const nextFormat = (format: PhotoFormat): PhotoFormat => ORDER[(ORDER.indexOf(format) + 1) % ORDER.length] ?? 'wide';

export interface PhotoView {
  /** Focal length on a full-frame camera, millimetres. */
  readonly lens: number;
  /** 0 has everything sharp, 1 only the car. */
  readonly blur: number;
  /** Degrees the camera leans over, positive clockwise. */
  readonly tilt: number;
  /** Where the car stands in the picture: -1 to 1 from left to right and from bottom to top, 0 in the middle. */
  readonly across: number;
  readonly up: number;
  readonly format: PhotoFormat;
}

export const START: PhotoView = { lens: 70, blur: 0.4, tilt: 0, across: 0, up: 0, format: 'wide' };

/** What can be set, with the ends of its slider. */
export const LIMITS = {
  lens: { min: 18, max: 200 },
  blur: { min: 0, max: 1 },
  tilt: { min: -45, max: 45 },
  across: { min: -0.8, max: 0.8 },
  up: { min: -0.8, max: 0.8 },
} as const;
export type PhotoDial = keyof typeof LIMITS;

export const within = (dial: PhotoDial, value: number): number => clamp(value, LIMITS[dial].min, LIMITS[dial].max);
/** The lens on its slider, 0 to 1: every step is the same share of the picture. */
export const lensAt = (share: number): number => LIMITS.lens.min * (LIMITS.lens.max / LIMITS.lens.min) ** share;
export const shareOf = (lens: number): number => Math.log(lens / LIMITS.lens.min) / Math.log(LIMITS.lens.max / LIMITS.lens.min);

/** Half the height a lens sees at 1 m: the film is 24 mm high. */
export const reachOf = (lens: number): number => 12 / lens;

/** The largest frame of a format in the space left for it. */
export const frameIn = (format: PhotoFormat, width: number, height: number): { width: number; height: number } => {
  const f = FORMATS[format];
  const scale = Math.min(width / f.width, height / f.height);
  return { width: f.width * scale, height: f.height * scale };
};

/** The size a graphics card can draw, in the shape of the format. */
export const sizeOf = (format: PhotoFormat, most: number): { width: number; height: number } => {
  const f = FORMATS[format];
  const scale = Math.min(1, most / Math.max(f.width, f.height));
  return { width: Math.round(f.width * scale), height: Math.round(f.height * scale) };
};
