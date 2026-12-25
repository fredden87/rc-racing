import { clamp01, fbm2, noise2, smoothstep } from '@/shared';
import { SURFACES } from '@/features/surfaces';
import type { Site } from './kit';
import { linePoint } from './kit';

/** A baked pool of light on the ground. */
export interface Pool {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly strength: number;
}

export interface Raster {
  readonly data: Uint8Array<ArrayBuffer>;
  readonly width: number;
  readonly height: number;
  /** World position of the first texel and the texel spacing. */
  readonly x: number;
  readonly z: number;
  readonly texel: number;
}

/** The most surfaces the ground can show at one track. */
export const PALETTE = 8;

/** The surfaces that lie on this track's ground, by index, in the order of the channels of its weight maps. */
export const surfacesOn = (site: Site): number[] => {
  const used = SURFACES.map((_, i) => i).filter((i) => site.track.ground.surfaces.includes(i));
  if (used.length > PALETTE) throw new Error(`${site.track.def.id} has more than ${PALETTE} surfaces`);
  return used;
};

/** Where the surfaces of the palette lie, as two RGBA weight maps with soft borders. */
export const splatMaps = (site: Site, palette: readonly number[]): { first: Raster; second: Raster } => {
  const g = site.track.ground;
  const width = Math.floor((g.cols - 1) / 2) + 1;
  const height = Math.floor((g.rows - 1) / 2) + 1;
  const first = new Uint8Array(width * height * 4);
  const second = new Uint8Array(width * height * 4);
  const counts = new Float32Array(SURFACES.length);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      counts.fill(0);
      let total = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const r = Math.min(g.rows - 1, Math.max(0, y * 2 + dy));
        for (let dx = -2; dx <= 2; dx++) {
          const c = Math.min(g.cols - 1, Math.max(0, x * 2 + dx));
          const s = g.surfaces[r * g.cols + c] ?? 0;
          counts[s] = (counts[s] ?? 0) + 1;
          total++;
        }
      }
      const q = (y * width + x) * 4;
      for (let i = 0; i < 4; i++) {
        first[q + i] = Math.round(((counts[palette[i] ?? -1] ?? 0) / total) * 255);
        second[q + i] = Math.round(((counts[palette[i + 4] ?? -1] ?? 0) / total) * 255);
      }
    }
  const frame = { width, height, x: g.originX, z: g.originZ, texel: g.cell * 2 };
  return { first: { data: first, ...frame }, second: { data: second, ...frame } };
};

/** Red: the groove of the racing line. Green: tyre marks. Blue: loose marbles. Alpha: lamp light. */
export const detailMap = (site: Site, pools: readonly Pool[]): Raster => {
  const { track, bounds } = site;
  const texel = site.quality === 'low' ? 0.1 : 0.055;
  const width = Math.ceil((bounds.x1 - bounds.x0) / texel) + 1;
  const height = Math.ceil((bounds.z1 - bounds.z0) / texel) + 1;
  const wear = new Float32Array(width * height);
  const wide = new Float32Array(width * height);
  const marks = new Float32Array(width * height);
  const length = track.center.length;
  const p = linePoint();

  /** Raises a soft round spot in a layer to at least its own strength. */
  const spot = (layer: Float32Array, x: number, z: number, sigma: number, strength: number): void => {
    const cx = (x - bounds.x0) / texel;
    const cz = (z - bounds.z0) / texel;
    const reach = Math.max(1, Math.ceil((sigma * 2.2) / texel));
    const falloff = (texel * texel) / (2 * sigma * sigma);
    for (let r = Math.max(0, Math.round(cz) - reach); r <= Math.min(height - 1, Math.round(cz) + reach); r++)
      for (let c = Math.max(0, Math.round(cx) - reach); c <= Math.min(width - 1, Math.round(cx) + reach); c++) {
        const v = strength * Math.exp(-((c - cx) ** 2 + (r - cz) ** 2) * falloff);
        const q = r * width + c;
        if (v > (layer[q] ?? 0)) layer[q] = v;
      }
  };
  const put = (layer: Float32Array, s: number, offset: number, sigma: number, strength: number): void => {
    track.center.at(s, p);
    spot(layer, p.x + p.tz * offset, p.z - p.tx * offset, sigma, strength);
  };

  for (let s = 0; s < length; s += 0.09) put(wear, s, track.racing.offsetAt(s), 0.19, 0.85 + 0.15 * noise2(s * 0.7, 0, 5));
  for (let s = 0; s < length; s += 0.3) put(wide, s, track.racing.offsetAt(s), 0.46, 1);
  // Wheel tracks: many cars, each a little off the ideal line, pressing hardest into and out of corners.
  for (let car = 0; car < 6; car++) {
    for (let s = 0; s < length; s += 0.035) {
      const load = Math.min(1, Math.abs(track.racing.curvatureAt(s + 0.8)) * 1.6 + 0.12);
      const gate = smoothstep(-0.1, 0.45, noise2(s * 0.35, car * 7.3, 17));
      const strength = load * gate;
      if (strength < 0.04) continue;
      const offset = track.racing.offsetAt(s) + noise2(s * 0.22, car * 3.1, 13) * 0.42 + (car - 2.5) * 0.04;
      for (const wheel of [-0.1, 0.1]) put(marks, s, offset + wheel, 0.022, strength);
    }
  }

  const lamp = new Float32Array(width * height);
  for (const pool of pools) {
    const c0 = Math.max(0, Math.floor((pool.x - pool.radius - bounds.x0) / texel));
    const c1 = Math.min(width - 1, Math.ceil((pool.x + pool.radius - bounds.x0) / texel));
    const r0 = Math.max(0, Math.floor((pool.z - pool.radius - bounds.z0) / texel));
    const r1 = Math.min(height - 1, Math.ceil((pool.z + pool.radius - bounds.z0) / texel));
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        const d = ((bounds.x0 + c * texel - pool.x) ** 2 + (bounds.z0 + r * texel - pool.z) ** 2) / (pool.radius * pool.radius);
        if (d < 1) lamp[r * width + c] = (lamp[r * width + c] ?? 0) + pool.strength * (1 - d) * (1 - d);
      }
  }

  const data = new Uint8Array(width * height * 4);
  for (let r = 0; r < height; r++)
    for (let c = 0; c < width; c++) {
      const q = r * width + c;
      data[q * 4 + 3] = Math.round(clamp01(lamp[q] ?? 0) * 255);
      if (r === 0 || c === 0 || r === height - 1 || c === width - 1) continue;
      const x = bounds.x0 + c * texel;
      const z = bounds.z0 + r * texel;
      const cover = track.coverageAt(x, z);
      let marbles = 0;
      if (cover < 1.02) marbles = smoothstep(0.35, 0.92, cover) * (1 - (wide[q] ?? 0)) * clamp01(0.75 + fbm2(x * 1.4, z * 1.4, 29, 3));
      data[q * 4] = Math.round(clamp01(wear[q] ?? 0) * 255);
      data[q * 4 + 1] = Math.round(clamp01(marks[q] ?? 0) * 255);
      data[q * 4 + 2] = Math.round(clamp01(marbles) * 255);
    }
  return { data, width, height, x: bounds.x0, z: bounds.z0, texel };
};
