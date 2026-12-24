/**
 * The layout of a car's one paint texture. Every painted surface is a flat projection into its own
 * region: top view, both side views, wing, nose face, tail face and plain colour swatches.
 */
export interface Bounds {
  readonly zMin: number;
  readonly zMax: number;
  readonly yMin: number;
  readonly yMax: number;
  readonly xMax: number;
}

/** Fractions of the canvas, measured from its top left corner. */
export interface Region {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export const REGIONS = {
  top: { x: 0, y: 0, w: 1, h: 0.42 },
  left: { x: 0, y: 0.425, w: 1, h: 0.23 },
  right: { x: 0, y: 0.665, w: 1, h: 0.23 },
  wing: { x: 0, y: 0.905, w: 0.4, h: 0.095 },
  nose: { x: 0.41, y: 0.905, w: 0.19, h: 0.095 },
  tail: { x: 0.61, y: 0.905, w: 0.19, h: 0.095 },
  swatch: { x: 0.81, y: 0.905, w: 0.19, h: 0.095 },
} as const satisfies Record<string, Region>;

export const SWATCH = { base: 0, accent: 1, trim: 2, dark: 3 } as const;

/** Texture coordinates of a point given as fractions across and down a region. */
export const regionUv = (r: Region, a: number, b: number): [number, number] => [r.x + a * r.w, 1 - (r.y + b * r.h)];

/**
 * A spot in the middle of a plain colour. Every vertex gets a slightly different one: a triangle on a single point of the
 * texture has nothing to filter over, and some drivers return NaN for it, which bloom then spreads over the whole picture.
 */
export const swatchUv = (index: number, vertex: number): [number, number] =>
  regionUv(REGIONS.swatch, (index + 0.4 + 0.2 * ((vertex * 0.618034) % 1)) / 4, 0.4 + 0.2 * ((vertex * 0.754878) % 1));

/** `side` +1 is the car's left (+x), -1 its right. Text reads forwards on both. */
export const sideUv = (b: Bounds, side: number, z: number, y: number): [number, number] =>
  regionUv(
    side > 0 ? REGIONS.left : REGIONS.right,
    side > 0 ? (b.zMax - z) / (b.zMax - b.zMin) : (z - b.zMin) / (b.zMax - b.zMin),
    (b.yMax - y) / (b.yMax - b.yMin),
  );

export const topUv = (b: Bounds, z: number, x: number): [number, number] =>
  regionUv(REGIONS.top, (z - b.zMin) / (b.zMax - b.zMin), (b.xMax - x) / (2 * b.xMax));
