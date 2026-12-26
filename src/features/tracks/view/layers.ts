import { clamp01, createRng, fbm2, lerp, noise2, smoothstep } from '@/shared';
import type { SurfaceId } from '@/features/surfaces';
import type { Sward } from './sward';
import { laySward } from './sward';

/** The baked, tiling textures of some surfaces, one array layer each in the order they were asked for. */
export interface Layers {
  readonly size: number;
  /** sRGB colour, roughness in alpha. */
  readonly albedo: Uint8Array<ArrayBuffer>;
  /** Tangent normal in red and green, height in alpha. */
  readonly bump: Uint8Array<ArrayBuffer>;
}

/** Tiling noise fields that all materials are mixed from. */
interface Fields {
  readonly broad: Float32Array;
  readonly medium: Float32Array;
  readonly fine: Float32Array;
  readonly grain: Float32Array;
  /** Distance to the nearest pebble centre, and that pebble's random value. */
  readonly near: Float32Array;
  readonly stone: Float32Array;
}

const CELLS = 36;

const makeFields = (size: number): Fields => {
  const n = size * size;
  const make = (): Float32Array => new Float32Array(n);
  const f = { broad: make(), medium: make(), fine: make(), grain: make(), near: make(), stone: make() };
  const rng = createRng(4177);
  const px = Float32Array.from({ length: CELLS * CELLS }, () => rng.range(0.15, 0.85));
  const py = Float32Array.from({ length: CELLS * CELLS }, () => rng.range(0.15, 0.85));
  const pv = Float32Array.from({ length: CELLS * CELLS }, () => rng.next());
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const u = x / size;
      const v = y / size;
      f.broad[i] = fbm2(u * 4, v * 4, 11, 4, 4);
      f.medium[i] = fbm2(u * 18, v * 18, 23, 3, 18);
      f.fine[i] = noise2(u * 72, v * 72, 31, 72);
      f.grain[i] = noise2(u * 210, v * 210, 41, 210);
      const gx = u * CELLS;
      const gy = v * CELLS;
      const cx = Math.floor(gx);
      const cy = Math.floor(gy);
      let best = 9;
      let value = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const q = ((cy + dy + CELLS) % CELLS) * CELLS + ((cx + dx + CELLS) % CELLS);
          const d = Math.hypot(cx + dx + (px[q] ?? 0) - gx, cy + dy + (py[q] ?? 0) - gy);
          if (d < best) {
            best = d;
            value = pv[q] ?? 0;
          }
        }
      f.near[i] = best;
      f.stone[i] = value;
    }
  return f;
};

interface Sample {
  r: number;
  g: number;
  b: number;
  /** Height in texels of a 512 texture. */
  h: number;
  rough: number;
}

/** Values of the fields at one texel, plus the texel position in 0..1. */
interface Noise {
  u: number;
  v: number;
  broad: number;
  medium: number;
  fine: number;
  grain: number;
  near: number;
  stone: number;
  /** Same pebble fields at twice the frequency, for aggregate and crumbs. */
  smallNear: number;
  smallStone: number;
  /** Index of the texel, and the blades of a lawn at each. */
  at: number;
  lawn: Sward;
}

type Paint = (n: Noise, out: Sample) => void;

const tone = (out: Sample, r: number, g: number, b: number, k: number): void => {
  out.r = r * k;
  out.g = g * k;
  out.b = b * k;
};

/** How far up a rounded stone of radius `r` a texel is, 0 at its rim and outside. */
const pebble = (distance: number, r: number): number => clamp01(1 - (distance / r) ** 2);

const clay: Paint = (n, out) => {
  const k = 1 + n.broad * 0.28 + n.medium * 0.2 + n.fine * 0.09 + n.grain * 0.08;
  tone(out, 0.235, 0.096, 0.043, k);
  // Small stones and chips pressed flat into the surface.
  const chip = n.smallNear < 0.24 && n.smallStone > 0.82 ? 1 : 0;
  if (chip) tone(out, 0.3, 0.17, 0.1, k);
  out.h = n.broad * 3 + n.medium * 1.6 + n.fine * 0.7 + n.grain * 0.3 + chip * 0.8;
  out.rough = 0.72 + n.medium * 0.14 - chip * 0.08;
};

/** Dry earth trodden flat, with loose crumbs of it lying about: most of the ground is level, or it looks like leather. */
const dirt: Paint = (n, out) => {
  const uneven = n.fine * 0.16 + n.grain * 0.1;
  const crumb = n.stone > 0.8 ? pebble(n.near + uneven, 0.14 + (n.stone - 0.8) * 1.1) : 0;
  const small = n.smallStone > 0.62 ? pebble(n.smallNear + uneven, 0.12 + (n.smallStone - 0.62) * 0.7) : 0;
  const up = Math.max(crumb, small);
  const k = 1 + n.broad * 0.35 + n.medium * 0.34 + n.fine * 0.12 + n.grain * 0.24 + up * 0.3;
  tone(out, 0.205, 0.121, 0.06, k);
  out.h = n.broad * 3 + n.medium * 1.8 + n.fine * 0.8 + n.grain * 0.7 + crumb * 3 + small * 1.5;
  out.rough = 0.96;
};

const grass: Paint = (n, out) => {
  // Blades trodden flat over dark thatch. Where feet and wheels wore it thin they are straw and the soil shows.
  const blade = n.lawn.height[n.at] ?? 0;
  const shade = n.lawn.shade[n.at] ?? 0;
  const dry = smoothstep(0.05, 0.5, n.medium + (shade - 0.5) * 0.5);
  const worn = smoothstep(0.1, 0.55, n.medium) * 0.45;
  const k = 1 + n.broad * 0.4 + n.grain * 0.12;
  if (blade > worn) {
    // Low blades lie in the shade of those above them.
    const light = (0.5 + blade * 0.68) * (0.7 + shade * 0.6);
    tone(out, lerp(0.062, 0.19, dry), lerp(0.122, 0.165, dry), lerp(0.024, 0.062, dry), k * light);
  } else tone(out, 0.075, 0.062, 0.034, k * 0.7);
  out.h = Math.max(blade, worn) * 2.4 + n.medium * 1.6 + n.grain * 0.3;
  out.rough = 0.92;
};

const carpet: Paint = (n, out) => {
  // Needle felt: fibres lying every way, with a few pale flecks.
  const fleck = n.smallNear < 0.16 && n.smallStone > 0.86 ? 1 : 0;
  const fibre = noise2(n.u * 300, n.v * 90, 61, 0) * 0.5 + noise2(n.u * 90, n.v * 300, 63, 0) * 0.5;
  const k = 1 + n.broad * 0.12 + n.grain * 0.3 + fibre * 0.35;
  tone(out, 0.036, 0.05, 0.082, k);
  if (fleck) tone(out, 0.1, 0.12, 0.16, k);
  out.h = n.grain * 0.8 + fibre * 0.9;
  out.rough = 0.98;
};

/** Rolled flat and driven smooth: fine grit of every shape in dark tar, which shows between it, and rarely a larger stone. All of it is level, or low sun makes cobbles of it. */
const asphalt: Paint = (n, out) => {
  const uneven = n.grain * 0.16 + n.fine * 0.08;
  const large = n.stone > 0.93 ? smoothstep(0.34, 0.24, n.near + uneven) : 0;
  const reach = 0.24 + n.smallStone * 0.24;
  const small = n.smallStone > 0.3 ? smoothstep(reach, reach - 0.12, n.smallNear + uneven) : 0;
  const stone = Math.max(large, small);
  // Every stone has a shade of its own. Most are as dark as the tar they lie in; a few are pale.
  const shade = ((large > small ? n.stone : n.smallStone) * 23.7) % 1;
  const k = 1 + n.broad * 0.16 + n.medium * 0.1 + n.grain * 0.26;
  const pale = shade > 0.88 ? 0.5 : 0;
  tone(out, 0.066, 0.063, 0.06, k * (0.76 + stone * (0.08 + shade * 0.42 + pale)));
  out.h = stone * (0.2 + shade * 0.25) + n.fine * 0.2 + n.grain * 0.55;
  out.rough = 0.88 - stone * shade * 0.12;
};

const concrete: Paint = (n, out) => {
  const speck = n.smallNear < 0.2 && n.smallStone > 0.7 ? 0.8 : 1;
  const k = (1 + n.broad * 0.2 + n.medium * 0.08 + n.grain * 0.05) * speck;
  tone(out, 0.2, 0.19, 0.175, k);
  out.h = n.grain * 0.3 + n.medium * 0.4;
  out.rough = 0.62 + n.broad * 0.15;
};

const sand: Paint = (n, out) => {
  const shell = n.smallNear < 0.18 && n.smallStone > 0.9 ? 1 : 0;
  const k = 1 + n.broad * 0.18 + n.medium * 0.1 + n.grain * 0.2;
  tone(out, 0.56, 0.41, 0.215, k);
  if (shell) tone(out, 0.72, 0.65, 0.5, 1);
  out.h = n.broad * 4 + n.medium * 1.5 + n.grain * 0.8 + shell * 1.5;
  out.rough = 0.94;
};

const gravel: Paint = (n, out) => {
  // Sandy fines rolled flat, grit all over and here and there a stone the size of a wheel nut or larger.
  const uneven = n.fine * 0.1 + n.grain * 0.05;
  const small = n.smallStone > 0.35 ? pebble(n.smallNear + uneven, 0.2 + n.smallStone * 0.24) : 0;
  const large = n.stone > 0.86 ? pebble(n.near + uneven, 0.16 + (n.stone - 0.86) * 1.3) : 0;
  const up = Math.max(small, large);
  tone(out, 0.3, 0.232, 0.142, 1 + n.broad * 0.22 + n.medium * 0.22 + n.grain * 0.2);
  if (up > 0) {
    const v = large > 0 ? n.stone : n.smallStone;
    // Stones differ in shade and in how warm they are, and darken where they sink into the fines.
    const shade = (0.62 + ((v * 17.3) % 1) * 0.62 + n.grain * 0.1) * (0.62 + 0.38 * smoothstep(0, 0.35, up));
    const warm = (v * 41.7) % 1;
    tone(out, lerp(0.25, 0.34, warm), lerp(0.235, 0.265, warm), lerp(0.205, 0.175, warm), shade);
  }
  out.h = n.broad * 2 + n.medium * 1.2 + n.grain * 0.6 + small * 2.2 + large * 4;
  out.rough = 0.93 - up * 0.08;
};

const rock: Paint = (n, out) => {
  // Sandstone in weathered layers, from ochre to rust, with cracks, pits and pale lichen.
  const layer = noise2(n.u * 3, n.v * 14, 181, 0) * 0.6 + n.medium * 0.5;
  const band = smoothstep(-0.25, 0.45, layer);
  tone(out, lerp(0.35, 0.45, band), lerp(0.2, 0.3, band), lerp(0.115, 0.185, band), 0.92 + n.broad * 0.2 + n.fine * 0.16 + n.grain * 0.14);
  const crack = (1 - smoothstep(0.004, 0.022, Math.abs(noise2(n.u * 3, n.v * 7, 191, 0) + n.fine * 0.05))) * smoothstep(-0.1, 0.3, n.medium);
  const pit = n.smallStone > 0.82 ? pebble(n.smallNear, 0.22) : 0;
  if (n.stone > 0.72 && n.near < 0.5) {
    const lichen = smoothstep(0.42, 0.2, n.near + n.fine * 0.16) * 0.55;
    out.r = lerp(out.r, 0.47, lichen);
    out.g = lerp(out.g, 0.47, lichen);
    out.b = lerp(out.b, 0.36, lichen);
  }
  const dark = 1 - crack * 0.5 - pit * 0.3;
  out.r *= dark;
  out.g *= dark;
  out.b *= dark;
  out.h = n.broad * 2 + layer * 2.6 + n.fine * 1.4 + n.grain * 0.6 - crack * 3 - pit * 2;
  out.rough = 0.92 + n.grain * 0.05;
};

const wood: Paint = (n, out) => {
  // Two plywood sheets across the tile, peeled from the log: wide flames where the year rings were cut flat, fine fibre along u.
  const sheet = Math.floor(n.v * 2);
  const rings = (noise2(n.u * 2, n.v * 9, 71 + sheet * 7, 0) + noise2(n.u * 6, n.v * 26, 73, 0) * 0.16) * 6;
  const at = rings - Math.floor(rings);
  // Pale early wood darkens slowly to a sharp late edge.
  const ring = smoothstep(0.15, 0.85, at) * smoothstep(1, 0.93, at);
  const fibre = noise2(n.u * 12, n.v * 330, 75, 0) * 0.6 + noise2(n.u * 34, n.v * 500, 77, 0) * 0.4;
  const joint = Math.abs(n.v * 2 - Math.round(n.v * 2)) < 0.008 ? 1 : 0;
  const screwU = Math.abs(n.u * 4 - Math.round(n.u * 4)) / 4;
  const screwV = Math.abs(n.v * 2 - Math.round(n.v * 2)) / 2;
  const screw = Math.hypot(screwU, screwV - 0.022) < 0.006 ? 1 : 0;
  const k = 1.06 - ring * 0.2 + sheet * 0.07 + fibre * 0.16 + n.broad * 0.16;
  tone(out, 0.4, lerp(0.262, 0.236, ring), lerp(0.128, 0.1, ring), k);
  if (joint) tone(out, 0.09, 0.055, 0.03, 1);
  if (screw) tone(out, 0.16, 0.17, 0.18, 1);
  out.h = fibre * 0.22 - joint * 2.5 - screw * 1.5 + n.grain * 0.1;
  out.rough = screw ? 0.35 : 0.64 - ring * 0.06;
};

const turf: Paint = (n, out) => {
  // Blue hockey turf: short bristles standing in rows, with the sand it was filled with showing between them.
  const row = 0.5 + 0.5 * Math.sin((n.u + noise2(n.u * 6, n.v * 6, 83, 6) * 0.004) * Math.PI * 2 * 64);
  const bristle = noise2(n.u * 256, n.v * 256, 81, 256) * 0.6 + n.grain * 0.4;
  const bare = smoothstep(-0.5, 0.7, n.broad * 0.8 + n.medium * 0.5 + bristle * 0.7) * 0.2;
  const k = 1 + n.broad * 0.16 + bristle * 0.55 + (row - 0.5) * 0.24;
  tone(out, lerp(0.022, 0.25, bare), lerp(0.088, 0.21, bare), lerp(0.2, 0.17, bare), k);
  out.h = bristle * 1.3 + row * 0.9 - bare * 0.8;
  out.rough = 0.9;
};

const snow: Paint = (n, out) => {
  // Rolled hard: smooth, with crumbs of broken crust pressed in and a glaze in the hollows.
  const crumb = n.smallStone > 0.62 ? pebble(n.smallNear + n.fine * 0.08, 0.16 + (n.smallStone - 0.62) * 0.5) : 0;
  const k = 1 + n.broad * 0.07 + n.medium * 0.06 + n.grain * 0.03 + crumb * 0.08;
  tone(out, 0.47, 0.55, 0.66, k);
  out.h = n.broad * 2 + n.medium * 1.3 + n.fine * 0.4 + n.grain * 0.3 + crumb * 1.6;
  out.rough = 0.72 + n.medium * 0.1;
};

const ice: Paint = (n, out) => {
  // Dark, clear ice with white cracks and frozen bubbles, dusted here and there.
  const crack = smoothstep(0.035, 0, Math.abs(n.broad + n.fine * 0.03)) * 0.8 + smoothstep(0.03, 0, Math.abs(n.medium * 0.6 - 0.12)) * 0.35;
  const bubble = n.smallNear < 0.12 && n.smallStone > 0.7 ? 0.5 : 0;
  const dusted = smoothstep(0.1, 0.5, n.broad * 0.8 + n.fine * 0.25) * 0.5;
  const white = clamp01(crack + bubble + dusted);
  tone(out, lerp(0.15, 0.62, white), lerp(0.27, 0.7, white), lerp(0.36, 0.78, white), 1 + n.medium * 0.12);
  out.h = n.broad * 0.8 + dusted * 0.8 - crack * 0.5;
  out.rough = lerp(0.14, 0.6, white);
};

const powder: Paint = (n, out) => {
  // Fresh and deep: soft hollows, and grains that catch the light.
  const k = 1 + n.broad * 0.05 + n.medium * 0.04 + n.grain * 0.05;
  tone(out, 0.71, 0.77, 0.86, k);
  out.h = n.broad * 5 + n.medium * 2.2 + n.fine * 0.5 + n.grain * 0.5;
  out.rough = 0.84;
};

const PAINTS: Record<SurfaceId, Paint> = { clay, dirt, grass, carpet, asphalt, sand, gravel, wood, turf, snow, ice, powder, rock };

const encode = (v: number): number => {
  const c = clamp01(v);
  return Math.round(255 * (c < 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));
};

interface Layer {
  readonly albedo: Uint8Array<ArrayBuffer>;
  readonly bump: Uint8Array<ArrayBuffer>;
}

const cache = new Map<string, Layer>();
let fieldCache: { size: number; fields: Fields } | null = null;

const BARE: Sward = { height: new Float32Array(0), shade: new Float32Array(0) };

/** Bakes a material once per size. */
const bake = (size: number, paint: Paint): Layer => {
  if (fieldCache?.size !== size) fieldCache = { size, fields: makeFields(size) };
  const f = fieldCache.fields;
  const texels = size * size;
  const albedo = new Uint8Array(texels * 4);
  const bump = new Uint8Array(texels * 4);
  const height = new Float32Array(texels);
  const out: Sample = { r: 0, g: 0, b: 0, h: 0, rough: 1 };
  const n: Noise = { u: 0, v: 0, broad: 0, medium: 0, fine: 0, grain: 0, near: 0, stone: 0, smallNear: 0, smallStone: 0, at: 0, lawn: paint === grass ? laySward(size) : BARE };
  // Heights are in texels, so a smaller texture needs smaller numbers for the same slopes.
  const relief = size / 512;
  let low = Infinity;
  let high = -Infinity;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const small = ((y * 2) % size) * size + ((x * 2) % size);
      n.at = i;
      n.u = x / size;
      n.v = y / size;
      n.broad = f.broad[i] ?? 0;
      n.medium = f.medium[i] ?? 0;
      n.fine = f.fine[i] ?? 0;
      n.grain = f.grain[i] ?? 0;
      n.near = f.near[i] ?? 0;
      n.stone = f.stone[i] ?? 0;
      n.smallNear = f.near[small] ?? 0;
      n.smallStone = f.stone[small] ?? 0;
      paint(n, out);
      const q = i * 4;
      albedo[q] = encode(out.r);
      albedo[q + 1] = encode(out.g);
      albedo[q + 2] = encode(out.b);
      albedo[q + 3] = Math.round(clamp01(out.rough) * 255);
      height[i] = out.h * relief;
      low = Math.min(low, out.h);
      high = Math.max(high, out.h);
    }
  const span = Math.max(1e-3, high - low) * relief;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const nx = (height[y * size + ((x + size - 1) % size)] ?? 0) - (height[y * size + ((x + 1) % size)] ?? 0);
      const ny = (height[((y + size - 1) % size) * size + x] ?? 0) - (height[((y + 1) % size) * size + x] ?? 0);
      const l = Math.hypot(nx, ny, 2);
      const q = i * 4;
      bump[q] = Math.round((nx / l) * 127 + 128);
      bump[q + 1] = Math.round((ny / l) * 127 + 128);
      bump[q + 2] = 255;
      bump[q + 3] = Math.round(clamp01(((height[i] ?? 0) - low * relief) / span) * 255);
    }
  return { albedo, bump };
};

/** The textures of these surfaces; a hall paints its asphalt as the concrete floor around the carpet. */
export const bakeLayers = (size: number, hall: boolean, surfaces: readonly SurfaceId[]): Layers => {
  const albedo = new Uint8Array(size * size * 4 * surfaces.length);
  const bump = new Uint8Array(size * size * 4 * surfaces.length);
  surfaces.forEach((id, layer) => {
    const floor = hall && id === 'asphalt';
    const key = `${size}:${floor ? 'concrete' : id}`;
    const done = cache.get(key) ?? bake(size, floor ? concrete : PAINTS[id]);
    cache.set(key, done);
    albedo.set(done.albedo, done.albedo.length * layer);
    bump.set(done.bump, done.bump.length * layer);
  });
  return { size, albedo, bump };
};
