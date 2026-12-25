import * as THREE from 'three';
import { createRng, fbm2, lerp, smoothstep } from '@/shared';
import type { SurfaceId, Weather } from '@/features/surfaces';
import { surfaceAt } from '@/features/surfaces';
import { snows } from '../catalog';
import { carriedOn, HARD } from './carried';
import type { Raster, Pool } from './detail';
import { detailMap, PALETTE, splatMaps, surfacesOn } from './detail';
import type { Site } from './kit';
import { bakeLayers } from './layers';

interface Finish {
  /** Metres covered by one repeat of the texture. */
  tile: number;
  /** How much of a rotated second copy is mixed in to hide the repeat. */
  mix: number;
  /** Colour multiplier in the groove. */
  tint: readonly [number, number, number];
  /** Roughness in the groove and how much the groove smooths the relief. */
  polish: number;
  flat: number;
  marks: number;
  marbles: number;
  /** Extra shine in damp patches. */
  damp: number;
  ripple: number;
  /** Taped carpet joints. */
  seam: number;
  /** 1 for what is cut from a roll or a sheet: its border is a clean line, where loose ground spills over. */
  cut: number;
}

const f = (v: Partial<Finish>): Finish => ({ tile: 1.2, mix: 1, tint: [0.8, 0.8, 0.8], polish: 0.7, flat: 0.5, marks: 0.2, marbles: 0, damp: 0, ripple: 0, seam: 0, cut: 0, ...v });

const FINISHES: Record<SurfaceId, Finish> = {
  clay: f({ tile: 1.15, tint: [0.6, 0.56, 0.66], polish: 0.58, flat: 0.8, marks: 0.34, marbles: 1, damp: 0.24 }),
  dirt: f({ tile: 1.1, tint: [0.8, 0.74, 0.7], polish: 0.78, flat: 0.65, marks: 0.24, marbles: 0.8 }),
  grass: f({ tile: 1.25, tint: [2.3, 1.2, 1.6], polish: 0.9, flat: 0.45, marks: 0.2 }),
  carpet: f({ tile: 0.55, mix: 0, tint: [0.78, 0.78, 0.84], polish: 0.8, flat: 0.3, marks: 0.22, seam: 1, cut: 1 }),
  asphalt: f({ tile: 0.48, tint: [0.66, 0.66, 0.7], polish: 0.52, flat: 0.55, marks: 0.45, marbles: 0.2 }),
  sand: f({ tile: 1.5, tint: [0.74, 0.69, 0.66], polish: 0.86, flat: 0.8, marks: 0.2, marbles: 0.5, ripple: 1 }),
  gravel: f({ tile: 0.6, tint: [1.12, 1.04, 0.94], polish: 0.82, flat: 0.72, marks: 0.2, marbles: 0.9 }),
  wood: f({ tile: 1.2, mix: 0, tint: [0.74, 0.72, 0.7], polish: 0.45, flat: 0, marks: 0.36, cut: 1 }),
  turf: f({ tile: 0.7, mix: 0, tint: [0.86, 0.84, 0.82], polish: 0.8, flat: 0.45, marks: 0.24, marbles: 0.35, seam: 0.45, cut: 1 }),
  snow: f({ tile: 1.4, tint: [0.66, 0.76, 0.87], polish: 0.42, flat: 0.75, marks: 0.24, marbles: 0.5 }),
  ice: f({ tile: 2.1, mix: 0, tint: [1.12, 1.1, 1.08], polish: 0.2, flat: 0.3, marks: 0 }),
  rock: f({ tile: 0.9, mix: 0.6, tint: [0.86, 0.84, 0.82], polish: 0.8, flat: 0.2, marks: 0.4 }),
  powder: f({ tile: 1.9, tint: [0.9, 0.93, 0.97], polish: 0.8, flat: 0.4, marks: 0.1 }),
};

/** After rain: how dark and shiny a surface soaks, and how readily water stands on it. */
const WATER: Record<SurfaceId, readonly [number, number]> = {
  clay: [0.85, 0.9],
  dirt: [0.9, 0.8],
  grass: [0.55, 0.12],
  carpet: [0, 0],
  asphalt: [1, 1],
  sand: [0.75, 0.2],
  gravel: [0.85, 0.55],
  wood: [0.9, 0.5],
  turf: [0.7, 0.45],
  snow: [0, 0],
  ice: [0, 0],
  powder: [0, 0],
  rock: [0.8, 0.15],
};

const noiseTexture = (): THREE.DataTexture => {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const u = x / size;
      const v = y / size;
      data[i] = Math.max(0, Math.min(255, 128 + fbm2(u * 4, v * 4, 201, 4, 4) * 160));
      data[i + 1] = Math.max(0, Math.min(255, 128 + fbm2(u * 7, v * 7, 211, 4, 7) * 160));
      data[i + 2] = Math.max(0, Math.min(255, 128 + fbm2(u * 11, v * 11, 223, 3, 11) * 160));
      data[i + 3] = Math.max(0, Math.min(255, 128 + fbm2(u * 48, v * 48, 227, 2, 48) * 170));
    }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
};

const mapTexture = (r: Raster): THREE.DataTexture => {
  const t = new THREE.DataTexture(r.data, r.width, r.height);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
};

const arrayTexture = (data: Uint8Array<ArrayBuffer>, size: number, layers: number, srgb: boolean): THREE.DataArrayTexture => {
  const t = new THREE.DataArrayTexture(data, size, size, layers);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};

/** Offset and scale that turn a world position into the texture coordinate of a raster. */
const placement = (r: Raster): THREE.Vector4 => new THREE.Vector4(r.x - r.texel / 2, r.z - r.texel / 2, 1 / (r.texel * r.width), 1 / (r.texel * r.height));

const DECLARE = /* glsl */ `
uniform sampler2DArray uAlbedo;
uniform sampler2DArray uBump;
uniform sampler2D uSplatA;
uniform sampler2D uSplatB;
uniform sampler2D uDetail;
uniform sampler2D uNoise;
uniform vec4 uSplatAt;
uniform vec4 uDetailAt;
uniform vec4 uShape[${PALETTE}];
uniform vec4 uGroove[${PALETTE}];
uniform vec4 uExtra[${PALETTE}];
uniform vec2 uWater[${PALETTE}];
uniform float uSoak;
uniform float uFresh;
uniform float uRain;
uniform float uClock;
uniform vec2 uMown[${PALETTE}];
uniform float uCut[${PALETTE}];
uniform vec3 uLamp;
varying vec3 vGround;
varying vec3 vUpward;

// Rings of the drops that fall into standing water: one drop at a time in every cell of a grid, at a place of its own.
vec2 rings(vec2 p, float cell) {
  vec2 id = floor(p / cell);
  float seed = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
  float beat = uClock * 1.6 + seed * 7.0;
  float age = fract(beat);
  vec2 shift = fract(vec2(seed * 57.3, seed * 113.9) + floor(beat) * vec2(0.37, 0.71)) - 0.5;
  vec2 d = (p / cell - id - 0.5 - shift * 0.4) * cell;
  float far = length(d);
  float wave = far - age * cell * 0.3;
  float there = step(seed, uRain) * (1.0 - age) * smoothstep(0.012, 0.0, abs(wave));
  return d / max(far, 0.001) * there * sign(wave);
}

void groundLayer(int l, vec2 p, float turn, out vec4 colour, out vec2 slope, out float rise) {
  float tile = uShape[l].x;
  vec2 uv = p / tile;
  vec2 uv2 = vec2(uv.y, -uv.x) * 0.61 + vec2(0.37, 0.71);
  vec4 c1 = texture(uAlbedo, vec3(uv, float(l)));
  vec4 b1 = texture(uBump, vec3(uv, float(l)));
  vec4 c2 = texture(uAlbedo, vec3(uv2, float(l)));
  vec4 b2 = texture(uBump, vec3(uv2, float(l)));
  float m = turn * uShape[l].y;
  colour = mix(c1, c2, m);
  vec2 n1 = b1.xy * 2.0 - 1.0;
  vec2 n2 = b2.xy * 2.0 - 1.0;
  // The second copy is turned a quarter, so its slopes turn back with it.
  slope = mix(n1, vec2(-n2.y, n2.x), m);
  rise = mix(b1.a, b2.a, m);
}
`;

const DECLARE_CARRIED = /* glsl */ `
uniform sampler2D uCarried;
uniform int uSoil;
uniform float uSwept;
uniform float uTakes[${PALETTE}];
`;

// Soil the wheels bring along from loose ground: it fills the pores first and lies on top where there is much of it.
const CARRIED = /* glsl */ `
float brought = texture(uCarried, (gp - uDetailAt.xy) * uDetailAt.zw).r * uSwept * mix(uTakes[i0], uTakes[i1], share);
if (brought > 0.0) {
  vec4 soil = textureGrad(uAlbedo, vec3(gp / uShape[uSoil].x, float(uSoil)), dFdx(gp) / uShape[uSoil].x, dFdy(gp) / uShape[uSoil].x);
  float lies = smoothstep(0.28, 0.62, brought + (0.5 - mix(r0, r1, share)) * 0.35 + (nNear.a - 0.5) * 0.5 + (nMid.a - 0.5) * 0.35) * (0.5 + 0.45 * brought);
  base = mix(base, soil.rgb * mix(vec3(1.0), uGroove[uSoil].rgb, 0.55) * (0.86 + 0.3 * nBroad.r), lies);
  rough = mix(rough, 0.95, lies);
}
`;

const SURFACE = /* glsl */ `
vec2 gp = vGround.xz;
vec4 nBroad = texture(uNoise, gp * 0.046);
vec4 nMid = texture(uNoise, gp * 0.43);
vec4 nNear = texture(uNoise, gp * 2.3);
// Loose ground has a ragged border. Near a sheet or a roll it runs straight.
vec2 plainUv = (gp - uSplatAt.xy) * uSplatAt.zw;
vec4 pa = texture(uSplatA, plainUv);
vec4 pb = texture(uSplatB, plainUv);
float cut = pa.r * uCut[0] + pa.g * uCut[1] + pa.b * uCut[2] + pa.a * uCut[3] + pb.r * uCut[4] + pb.g * uCut[5] + pb.b * uCut[6] + pb.a * uCut[7];
float loose = 1.0 - smoothstep(0.0, 0.2, cut);
vec2 splatUv = plainUv + ((vec2(nMid.g, nMid.b) - 0.5) * 0.34 + (vec2(nNear.r, nNear.g) - 0.5) * 0.09) * loose * uSplatAt.zw;
vec4 wa = texture(uSplatA, splatUv);
vec4 wb = texture(uSplatB, splatUv);
float weight[${PALETTE}] = float[${PALETTE}](wa.r, wa.g, wa.b, wa.a, wb.r, wb.g, wb.b, wb.a);
int i0 = 0;
int i1 = 0;
float w0 = -1.0;
float w1 = -1.0;
for (int i = 0; i < ${PALETTE}; i++) {
  if (weight[i] > w0) { i1 = i0; w1 = w0; i0 = i; w0 = weight[i]; }
  else if (weight[i] > w1) { i1 = i; w1 = weight[i]; }
}
float turn = smoothstep(0.42, 0.58, nMid.r);
vec4 c0; vec4 c1; vec2 s0; vec2 s1; float r0; float r1;
groundLayer(i0, gp, turn, c0, s0, r0);
groundLayer(i1, gp, turn, c1, s1, r1);
// The taller grain wins at the border, so one material spills into the other instead of fading.
float spill = max(1.0 - uCut[i0] - uCut[i1], 0.0);
float h0 = r0 * 0.6 * spill + w0 * 1.5;
float h1 = r1 * 0.6 * spill + w1 * 1.5;
float lip = max(h0, h1) - mix(0.06, 0.22, spill);
float b0 = max(h0 - lip, 0.0);
float b1 = max(h1 - lip, 0.0) * smoothstep(0.0, 0.08, w1);
float share = b1 / max(b0 + b1, 1e-4);
vec4 ground = mix(c0, c1, share);
vec2 slope = mix(s0, s1, share);
vec4 groove = mix(uGroove[i0], uGroove[i1], share);
vec4 shape = mix(uShape[i0], uShape[i1], share);
vec4 extra = mix(uExtra[i0], uExtra[i1], share);
vec3 base = ground.rgb;
float rough = ground.a;

base *= 0.8 + 0.4 * nBroad.r;
// Patches of warmer earth. Snow has none.
base = mix(base, base * vec3(1.12, 0.98, 0.86), smoothstep(0.45, 0.75, nBroad.g) * (1.0 - smoothstep(0.25, 0.4, ground.b)));

vec4 det = texture(uDetail, (gp - uDetailAt.xy) * uDetailAt.zw);
float wear = det.r * (0.7 + 0.6 * nMid.a);
base = mix(base, base * groove.rgb, clamp(wear, 0.0, 1.0));
rough = mix(rough, groove.a, clamp(wear, 0.0, 1.0));
float damp = extra.x * smoothstep(0.5, 0.72, nBroad.b);
base *= 1.0 - damp * 0.8;
// Damp ground has a soft sheen, never the mirror of standing water, and is pressed smoother than dry.
rough = mix(rough, min(rough, 0.56), clamp(damp * 4.0, 0.0, 1.0));
#CARRIED
base *= 1.0 - det.g * extra.y;
rough = mix(rough, rough * 0.8, det.g * extra.y);

// Stripes of a mown lawn: blades bent towards you are darker.
vec2 mown = mix(uMown[i0], uMown[i1], share);
mown.x *= smoothstep(-0.02, 0.0, min(min(splatUv.x, splatUv.y), min(1.0 - splatUv.x, 1.0 - splatUv.y)));
if (mown.x > 0.0) base *= 1.0 + mown.x * clamp(sin((gp.x + (nMid.r - 0.5) * 0.2) * 3.14159 / mown.y) * 9.0, -1.0, 1.0);

// Loose crumbs thrown off the line.
float crumb = smoothstep(0.6, 0.74, texture(uNoise, gp * 3.7).a) * det.b * extra.z;
base = mix(base, base * 1.8 + 0.012, crumb);
rough = mix(rough, 1.0, crumb);
slope += (vec2(nNear.b, nNear.a) - 0.5) * crumb * 2.4;

slope *= (1.0 - shape.w * clamp(wear, 0.0, 1.0)) * (1.0 - clamp(damp * 2.0, 0.0, 0.5));
float nearness = smoothstep(4.5, 0.8, length(vGround - cameraPosition));
slope += (texture(uBump, vec3(gp / shape.x * 6.3, float(i0))).xy * 2.0 - 1.0) * 0.55 * nearness * (1.0 - 0.6 * wear);
slope += (vec2(nMid.r, nMid.g) - 0.5) * 0.12;

// Wind ripples in loose sand.
float ripple = extra.w * (1.0 - clamp(wear * 1.4, 0.0, 1.0));
if (ripple > 0.001) {
  vec2 across = normalize(vec2(0.55, 0.83));
  float phase = dot(gp, across) * 46.0 + nMid.r * 9.0 + nBroad.r * 22.0;
  slope += across * cos(phase) * 0.3 * ripple;
  base *= 1.0 + sin(phase) * 0.07 * ripple;
}
// Carpet and turf are laid in two metre strips and taped at the joints.
float seam = shape.z * step(abs(fract(gp.y / 2.0 + 0.27) - 0.5), 0.0125);
base = mix(base, vec3(0.085, 0.09, 0.1) * (0.9 + 0.3 * nNear.a), seam);
rough = mix(rough, 0.5, seam);

// Rain darkens the ground and fills its pores; where it lies low and nobody drives, it stands in puddles.
vec2 water = mix(uWater[i0], uWater[i1], share);
if (water.x > 0.0) {
  float dried = clamp(wear, 0.0, 1.0);
  // The line the cars take dries first.
  float left = clamp(uSoak - (1.0 - uSoak) * dried, 0.0, 1.0);
  float soak = left * water.x * (0.82 + 0.18 * nMid.b) * (1.0 - 0.3 * dried);
  float level = smoothstep(0.985, 0.998, vUpward.y);
  float low = 0.55 + 0.16 * (1.0 - uSoak);
  float puddle = smoothstep(0.0, 0.25, left) * water.y * level * (1.0 - 0.75 * dried) * smoothstep(low, low + 0.05, nBroad.b + (nMid.g - 0.5) * 0.3 - (mix(r0, r1, share) - 0.5) * 0.06);
  base *= 1.0 - 0.45 * soak;
  rough *= 1.0 - 0.5 * soak;
  base *= 1.0 - 0.35 * puddle;
  rough = mix(rough, 0.05, puddle);
  slope *= 1.0 - 0.94 * puddle;
  if (uRain > 0.0 && puddle > 0.0) {
    // Far off the rings are finer than the picture.
    float seen = 1.0 - smoothstep(3.0, 9.0, length(cameraPosition - vGround));
    if (seen > 0.0) slope += (rings(vGround.xz, 0.11) + rings(vGround.zx + 5.3, 0.16)) * 0.3 * puddle * seen;
  }
}

// Fresh snow: it catches in the hollows first, evens out and whitens everything, and where the cars go it is soon pressed again.
if (uFresh > 0.0) {
  float worn = clamp(wear, 0.0, 1.0);
  float fallen = clamp(uFresh - (1.0 - uFresh) * worn, 0.0, 1.0);
  float cover = smoothstep(0.0, 0.6, fallen * 1.25 - 0.45 * nMid.b * (1.0 - fallen)) * (1.0 - 0.4 * worn);
  base = mix(base, vec3(0.78, 0.83, 0.9) * (0.94 + 0.12 * nNear.a), cover);
  rough = mix(rough, 0.95, cover);
  slope *= 1.0 - 0.45 * cover;
}

diffuseColor.rgb = base;
`;

/** Height of the land beyond the edge of the track's height grid. */
export type Horizon = (x: number, z: number, beyond: number) => number;

export interface GroundWork {
  /** 0..1 how much of the rain is still on it. */
  soak(wetness: number): void;
  /** `rain` 0..1 drops rings into the puddles at the time `now`. */
  rain(rain: number, now: number): void;
  /** Frees what the materials hold in uniforms, which the scene tree cannot see. */
  dispose(): void;
}

export const createGround = (site: Site, root: THREE.Object3D, pools: readonly Pool[], lamp: THREE.Color, horizon: Horizon, weather: Weather): GroundWork => {
  const { track, step, quality } = site;
  const g = track.ground;
  const palette = surfacesOn(site);
  const surfaces = palette.map((i) => surfaceAt(i).id);
  const layers = bakeLayers(quality === 'low' ? 256 : 512, track.def.venue === 'hall', surfaces);
  const splat = splatMaps(site, palette);
  const detail = detailMap(site, pools);
  const carried = carriedOn(site, detail);
  const soil = carried ? surfaces.indexOf(carried.soil) : -1;
  const textures = {
    uAlbedo: arrayTexture(layers.albedo, layers.size, surfaces.length, true),
    uBump: arrayTexture(layers.bump, layers.size, surfaces.length, false),
    uSplatA: mapTexture(splat.first),
    uSplatB: mapTexture(splat.second),
    uDetail: mapTexture(detail),
    uNoise: noiseTexture(),
    ...(carried && { uCarried: mapTexture(carried.raster) }),
  };
  const channels = Array.from({ length: PALETTE }, (_, i) => surfaces[i]);
  const finishes = channels.map((id) => {
    if (!id) return f({});
    // Indoors the asphalt layer is the bare concrete round the carpet: nobody has raced on it.
    if (track.def.venue === 'hall' && id === 'asphalt') return f({ tile: 2.2, flat: 0, marks: 0 });
    return FINISHES[id];
  });
  const uniforms = {
    uAlbedo: { value: textures.uAlbedo },
    uBump: { value: textures.uBump },
    uSplatA: { value: textures.uSplatA },
    uSplatB: { value: textures.uSplatB },
    uDetail: { value: textures.uDetail },
    uNoise: { value: textures.uNoise },
    uSplatAt: { value: placement(splat.first) },
    uDetailAt: { value: placement(detail) },
    uShape: { value: finishes.map((v) => new THREE.Vector4(v.tile, v.mix, v.seam, v.flat)) },
    uGroove: { value: finishes.map((v) => new THREE.Vector4(v.tint[0], v.tint[1], v.tint[2], v.polish)) },
    uExtra: { value: finishes.map((v) => new THREE.Vector4(v.damp, v.marks, v.marbles, v.ripple)) },
    uWater: { value: channels.map((id) => new THREE.Vector2(...(id && weather !== 'dry' ? WATER[id] : ([0, 0] as const)))) },
    uSoak: { value: 0 },
    uFresh: { value: 0 },
    uRain: { value: 0 },
    uClock: { value: 0 },
    // A football pitch is mown up and down in stripes.
    uMown: { value: channels.map((id) => new THREE.Vector2(id === 'grass' && track.def.venue === 'pitch' ? 0.2 : 0, 1.9)) },
    uCut: { value: finishes.map((v) => v.cut) },
    uLamp: { value: new THREE.Vector3(lamp.r, lamp.g, lamp.b) },
    ...(textures.uCarried && { uCarried: { value: textures.uCarried } }),
    uSoil: { value: soil },
    uSwept: { value: 1 },
    uTakes: { value: channels.map((id) => (id && HARD.includes(id) ? 1 : 0)) },
  };
  const material = new THREE.MeshStandardMaterial({ metalness: 0 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGround;\nvarying vec3 vUpward;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvUpward = normalize(mat3(modelMatrix) * objectNormal);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${DECLARE}${carried ? DECLARE_CARRIED : ''}`)
      .replace('#include <map_fragment>', SURFACE.replace('#CARRIED', carried ? CARRIED : ''))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(vUpward + vec3(slope.x, 0.0, slope.y)), 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uLamp * det.a;');
  };
  material.customProgramCacheKey = () => (carried ? 'tenths-ground-carried' : 'tenths-ground');

  const size = step * g.cell;
  const lastC = Math.floor((g.cols - 1) / step);
  const lastR = Math.floor((g.rows - 1) / step);
  const heightOf = (c: number, r: number): number =>
    g.heights[Math.min(lastR, Math.max(0, r)) * step * g.cols + Math.min(lastC, Math.max(0, c)) * step] ?? 0;
  const span = Math.round(12 / size);
  for (let r0 = 0; r0 < lastR; r0 += span)
    for (let c0 = 0; c0 < lastC; c0 += span) {
      const cols = Math.min(span, lastC - c0) + 1;
      const rows = Math.min(span, lastR - r0) + 1;
      const pos = new Float32Array(cols * rows * 3);
      const nor = new Float32Array(cols * rows * 3);
      const index: number[] = [];
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          const gc = c0 + c;
          const gr = r0 + r;
          pos.set([g.originX + gc * size, heightOf(gc, gr), g.originZ + gr * size], i * 3);
          const nx = heightOf(gc - 1, gr) - heightOf(gc + 1, gr);
          const nz = heightOf(gc, gr - 1) - heightOf(gc, gr + 1);
          const l = Math.hypot(nx, 2 * size, nz);
          nor.set([nx / l, (2 * size) / l, nz / l], i * 3);
          if (r > 0 && c > 0) index.push(i - cols - 1, i - 1, i - cols, i - cols, i - 1, i);
        }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setIndex(index);
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, material);
      mesh.receiveShadow = true;
      root.add(mesh);
    }

  root.add(skirt(site, material, heightOf, lastC, lastR, horizon));
  return {
    rain: (rain, now) => {
      uniforms.uRain.value = rain;
      uniforms.uClock.value = now;
    },
    soak: (wetness) => {
      // The rain takes the crumbs along and most of the rubber, and they do not come back in this race.
      const washed = weather === 'dry' ? 0 : weather === 'shower' ? wetness : 1;
      uniforms.uExtra.value.forEach((v, i) => {
        const { damp, marks, marbles } = finishes[i] ?? f({});
        v.set(damp * (1 - washed), marks * (1 - 0.5 * washed), marbles * (1 - washed), v.w);
      });
      uniforms.uSwept.value = 1 - 0.75 * washed;
      uniforms.uSoak.value = wetness;
      uniforms.uFresh.value = snows(track.def) ? wetness : 0;
    },
    dispose: () => {
      for (const t of Object.values(textures)) t.dispose();
    },
  };
};

/** Carries the ground from the edge of the height grid out to the horizon, so there is no world edge. */
const skirt = (
  site: Site,
  material: THREE.Material,
  heightOf: (c: number, r: number) => number,
  lastC: number,
  lastR: number,
  horizon: Horizon,
): THREE.Mesh => {
  const g = site.track.ground;
  const size = site.step * g.cell;
  const rng = createRng(site.track.def.seed);
  const edge: [number, number][] = [];
  for (let c = 0; c < lastC; c++) edge.push([c, 0]);
  for (let r = 0; r < lastR; r++) edge.push([lastC, r]);
  for (let c = lastC; c > 0; c--) edge.push([c, lastR]);
  for (let r = lastR; r > 0; r--) edge.push([0, r]);
  const halfX = (lastC * size) / 2;
  const halfZ = (lastR * size) / 2;
  const cx = g.originX + halfX;
  const cz = g.originZ + halfZ;
  const rings = [0, 0.5, 1.4, 3, 5.5, 9, 14, 21, 31, 45, 65, 100];
  const n = edge.length;
  const pos = new Float32Array(n * rings.length * 3);
  const index: number[] = [];
  rings.forEach((d, ring) => {
    edge.forEach(([c, r], k) => {
      const bx = g.originX + c * size;
      const bz = g.originZ + r * size;
      const x = cx + ((bx - cx) * (halfX + d)) / halfX;
      const z = cz + ((bz - cz) * (halfZ + d)) / halfZ;
      const jitter = d > 10 ? rng.range(-0.05, 0.05) : 0;
      const y = lerp(heightOf(c, r), horizon(x, z, d), smoothstep(0, 4, d)) + jitter;
      const i = ring * n + k;
      pos.set([x, y, z], i * 3);
      if (ring === rings.length - 1) return;
      const a = i;
      const b = ring * n + ((k + 1) % n);
      index.push(a, b, a + n, b, b + n, a + n);
    });
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
};
