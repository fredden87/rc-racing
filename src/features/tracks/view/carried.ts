import { clamp01, fbm2, noise2, smoothstep } from '@/shared';
import type { SurfaceId } from '@/features/surfaces';
import { surfaceAt } from '@/features/surfaces';
import type { Raster } from './detail';
import type { Site } from './kit';
import { linePoint } from './kit';

const LOOSE: readonly SurfaceId[] = ['clay', 'dirt', 'sand', 'snow'];
/** Where such soil stays lying in sight. */
export const HARD: readonly SurfaceId[] = ['asphalt', 'wood', 'carpet', 'turf', 'ice'];

/** Tyres have shaken off what they brought along after so many metres. */
const REACH = 5;
const STEP = 0.04;

export interface Carried {
  readonly soil: SurfaceId;
  /** Red: how much of the soil lies there. The frame is that of the detail map. */
  readonly raster: Raster;
}

/** What the wheels drag from loose ground onto hard, at every place where a lap crosses from one to the other. Null where it never does. */
export const carriedOn = (site: Site, frame: Omit<Raster, 'data'>): Carried | null => {
  const { track } = site;
  const { ground, center, racing } = track;
  const p = linePoint();
  const idAt = (s: number): SurfaceId => {
    center.at(((s % center.length) + center.length) % center.length, p);
    const c = Math.round((p.x - ground.originX) / ground.cell);
    const r = Math.round((p.z - ground.originZ) / ground.cell);
    return surfaceAt(ground.surfaces[r * ground.cols + c] ?? 0).id;
  };
  const borders: { at: number; soil: SurfaceId; onto: boolean }[] = [];
  let before = idAt(-STEP);
  for (let s = 0; s < center.length; s += STEP) {
    const now = idAt(s);
    if (LOOSE.includes(before) && HARD.includes(now)) borders.push({ at: s, soil: before, onto: true });
    else if (HARD.includes(before) && LOOSE.includes(now)) borders.push({ at: s, soil: now, onto: false });
    before = now;
  }
  const soil = borders.find((b) => b.onto)?.soil;
  if (!soil) return null;

  const { width, height, texel } = frame;
  const layer = new Float32Array(width * height);
  /** Lays an oval of soil, as long as it is wide, that only ever adds to what is there. */
  const dab = (s: number, offset: number, sigma: number, amount: number): void => {
    center.at(((s % center.length) + center.length) % center.length, p);
    const cx = (p.x + p.tz * offset - frame.x) / texel;
    const cz = (p.z - p.tx * offset - frame.z) / texel;
    const reach = Math.max(1, Math.ceil((sigma * 2.2) / texel));
    const falloff = (texel * texel) / (2 * sigma * sigma);
    for (let r = Math.max(0, Math.round(cz) - reach); r <= Math.min(height - 1, Math.round(cz) + reach); r++)
      for (let c = Math.max(0, Math.round(cx) - reach); c <= Math.min(width - 1, Math.round(cx) + reach); c++) {
        const q = r * width + c;
        layer[q] = Math.max(layer[q] ?? 0, amount * Math.exp(-((c - cx) ** 2 + (r - cz) ** 2) * falloff));
      }
  };
  borders.forEach(({ at, soil: kind, onto }, n) => {
    if (kind !== soil) return;
    const line = racing.offsetAt(at);
    // A dusting along the border itself, deeper where the cars go and on the side they leave by.
    const film = onto ? 1.1 : 0.45;
    for (let d = -0.3; d < film * 2.2; d += 0.07)
      for (let o = -2; o <= 2; o += 0.07) {
        const near = Math.exp(-((o - line) ** 2) / 0.9);
        const amount = Math.exp(-Math.max(0, d) / (film * (0.3 + 0.7 * near))) * (0.55 + 0.45 * near) * clamp01(0.75 + fbm2(o * 1.9 + n * 9, d * 1.1, 61, 3) * 1.3);
        dab(onto ? at + d : at - d, o, 0.06, amount);
      }
    if (!onto) return;
    // And the tracks of the wheels, each car a little off the line and none of them all the way.
    for (let car = 0; car < 9; car++) {
      const aside = noise2(car * 3.7, n * 5.1, 67) * 0.75;
      const far = REACH * (0.45 + 0.55 * Math.abs(noise2(car * 1.9, n * 2.3, 71)));
      for (const wheel of [-0.1, 0.1])
        for (let d = 0; d < far; d += STEP) {
          const patchy = smoothstep(-0.5, 0.35, noise2(d * 2.6, car * 5.3 + wheel * 11, 73));
          dab(at + d, racing.offsetAt(at + d) + aside + wheel, 0.042, (1 - (d / far) ** 1.5) * (0.45 + 0.55 * patchy));
        }
    }
  });
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < layer.length; i++) data[i * 4] = Math.round(clamp01(layer[i] ?? 0) * 255);
  return { soil, raster: { data, width, height, x: frame.x, z: frame.z, texel } };
};
