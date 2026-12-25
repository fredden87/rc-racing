import * as THREE from 'three';
import { PATCHES } from '../scuffs';

/** One car's dirt, shared by all its materials. Positions are in car space. */
export interface DirtUniforms {
  readonly uDirt: { value: number };
  readonly uDirtColor: { value: THREE.Color };
  /** Heights between which the dust thins out. */
  readonly uDirtBand: { value: THREE.Vector2 };
  /** Front axle z, rear axle z, wheel radius, half track. */
  readonly uDirtAxles: { value: THREE.Vector4 };
}

export const createDirtUniforms = (low: number, high: number, axles: THREE.Vector4): DirtUniforms => ({
  uDirt: { value: 0 },
  uDirtColor: { value: new THREE.Color(0.3, 0.2, 0.12) },
  uDirtBand: { value: new THREE.Vector2(low, high) },
  uDirtAxles: { value: axles },
});

const VERTEX = /* glsl */ `
vec4 carPosition = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
carPosition = instanceMatrix * carPosition;
#endif
vCarPosition = carPosition.xyz;
#include <project_vertex>`;

const HEAD = /* glsl */ `
#include <common>
uniform float uDirt;
uniform float uDirtBias;
uniform vec3 uDirtColor;
uniform vec2 uDirtBand;
uniform vec4 uDirtAxles;
varying vec3 vCarPosition;
float dirtHash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float dirtNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(dirtHash(i), dirtHash(i + vec3(1, 0, 0)), f.x), mix(dirtHash(i + vec3(0, 1, 0)), dirtHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(dirtHash(i + vec3(0, 0, 1)), dirtHash(i + vec3(1, 0, 1)), f.x), mix(dirtHash(i + vec3(0, 1, 1)), dirtHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
// Spray thrown back by a wheel lands just behind its axle.
float dirtSpray(float behind, float radius) {
  return smoothstep(0.0, radius * 0.8, behind) * (1.0 - smoothstep(radius * 1.7, radius * 3.2, behind));
}
float carDirt(vec3 p) {
  float low = 1.0 - smoothstep(uDirtBand.x, uDirtBand.y, p.y);
  float spray = max(dirtSpray(uDirtAxles.x - p.z, uDirtAxles.z), dirtSpray(uDirtAxles.y - p.z, uDirtAxles.z));
  spray *= smoothstep(uDirtAxles.w * 0.15, uDirtAxles.w * 0.75, abs(p.x));
  float grain = dirtNoise(p * 110.0) * 0.65 + dirtNoise(p * 430.0) * 0.35;
  float amount = uDirt * (0.3 + 0.85 * low + 0.6 * spray + uDirtBias);
  return clamp(amount * (0.25 + 1.5 * grain), 0.0, 0.93);
}`;

/**
 * Scrapes: hairlines along the car where the clear shell has slid over the ground or a board, and haze where they run together.
 * Finer than a pixel they fade to their average, so they do not sparkle.
 */
const SCUFFS = /* glsl */ `
uniform vec4 uScuffs[${PATCHES}];
float carScuffs(vec3 p) {
  float worn = 0.0;
  for (int i = 0; i < ${PATCHES}; i++) {
    vec4 s = uScuffs[i];
    if (s.w > 0.0) worn += s.w * (1.0 - smoothstep(0.012, 0.05 + 0.045 * s.w, distance(p, s.xyz)));
  }
  worn = min(worn, 1.0);
  if (worn < 0.01) return 0.0;
  float ragged = sqrt(worn) * (0.45 + 1.1 * dirtNoise(p * 60.0));
  vec3 q = vec3(p.x + p.z * 0.12, p.y - p.z * 0.07, p.z * 0.035) * 1050.0;
  float lines = smoothstep(1.02 - 0.62 * ragged, 1.12 - 0.55 * ragged, dirtNoise(q) * 0.72 + dirtNoise(q * 2.7) * 0.34);
  float fine = clamp(length(fwidth(q.xy)) * 0.8 - 0.4, 0.0, 1.0);
  return clamp(mix(lines, ragged * 0.42, fine) * 0.85 + ragged * 0.12, 0.0, 0.9);
}`;

/** Blends dust onto a material: more low down and behind the wheels. */
export const withDirt = <M extends THREE.MeshStandardMaterial>(material: M, dirt: DirtUniforms, bias: number, scuffs?: { value: Float32Array }): M => {
  const extra = { value: bias };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, dirt, { uDirtBias: extra }, scuffs && { uScuffs: scuffs });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCarPosition;')
      .replace('#include <project_vertex>', VERTEX);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', scuffs ? HEAD + SCUFFS : HEAD)
      .replace('#include <color_fragment>', `#include <color_fragment>${scuffs ? '\nfloat scuffMask = carScuffs(vCarPosition);\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.61, 0.58), scuffMask);' : ''}\nfloat dirtMask = carDirt(vCarPosition);\ndiffuseColor.rgb = mix(diffuseColor.rgb, uDirtColor, dirtMask);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>${scuffs ? '\nroughnessFactor = mix(roughnessFactor, 0.85, scuffMask);' : ''}\nroughnessFactor = mix(roughnessFactor, 0.96, dirtMask);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - dirtMask;')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= (1.0 - dirtMask)${scuffs ? ' * (1.0 - 0.8 * scuffMask)' : ''};\n#endif`);
  };
  material.customProgramCacheKey = () => (scuffs ? 'tenths-car-shell' : 'tenths-car-dirt');
  return material;
};

export interface LinkageMaterials {
  readonly rubber: THREE.Material;
  readonly plastic: THREE.Material;
  readonly metal: THREE.Material;
}

const plastic = (dirt: DirtUniforms): THREE.MeshStandardMaterial =>
  withDirt(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 }), dirt, 0.05);
const metal = (dirt: DirtUniforms): THREE.MeshStandardMaterial =>
  withDirt(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.85 }), dirt, 0);

export interface CarMaterials {
  readonly paint: THREE.MeshPhysicalMaterial;
  readonly plastic: THREE.MeshStandardMaterial;
  readonly metal: THREE.MeshStandardMaterial;
  /** The wheels and links are instanced, and instanced meshes need materials of their own (see castInstanced). */
  readonly linkage: LinkageMaterials;
  /** For spinning parts, which move in their own space and so take no dust. */
  readonly bare: THREE.MeshStandardMaterial;
}

export const createCarMaterials = (livery: THREE.Texture, dirt: DirtUniforms, scuffs: { value: Float32Array }): CarMaterials => ({
  paint: withDirt(
    new THREE.MeshPhysicalMaterial({
      map: livery,
      roughness: 0.34,
      metalness: 0.02,
      clearcoat: 1,
      clearcoatRoughness: 0.07,
      vertexColors: true,
      side: THREE.DoubleSide,
    }),
    dirt,
    0,
    scuffs,
  ),
  plastic: plastic(dirt),
  metal: metal(dirt),
  linkage: {
    rubber: withDirt(new THREE.MeshStandardMaterial({ color: '#1d1e21', vertexColors: true, roughness: 0.88, metalness: 0 }), dirt, 0.35),
    plastic: plastic(dirt),
    metal: metal(dirt),
  },
  bare: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.85 }),
});

export const createTankMaterial = (): THREE.MeshPhysicalMaterial =>
  new THREE.MeshPhysicalMaterial({ color: '#eef4ea', transparent: true, opacity: 0.32, roughness: 0.12, clearcoat: 1, depthWrite: false });
