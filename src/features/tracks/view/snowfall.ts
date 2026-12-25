import * as THREE from 'three';
import { createRng } from '@/shared';
import type { TimeOfDay } from '../types';

/** Width, height and depth in metres of the piece of falling snow that goes along with whoever looks. */
const BOX = [18, 7, 18] as const;

/** Flakes in that box: noon is clear, a few come down in the morning, and by dusk it snows. */
export const flakesAt = (time: TimeOfDay): number => ({ noon: 0, morning: 800, dusk: 4200, night: 4200 })[time];
/** And in a snow shower at its worst, on top of those. */
export const SHOWER_FLAKES = 20000;

export interface Snowfall {
  /** `strength` 0..1 is the share of the flakes that comes down now. */
  update(now: number, strength?: number): void;
  dispose(): void;
}

const VERTEX = /* glsl */ `
uniform float uTime;
uniform float uHeight;
uniform float uLast;
uniform vec3 uBox;
attribute vec3 aFlake;
varying float vAlpha;
void main() {
  // Every flake keeps its own place in the world; the box only decides which of its repeats is near enough to draw.
  vec3 at = position * uBox;
  at.y -= uTime * aFlake.y;
  at.xz += uTime * vec2(0.34, 0.12) + 0.13 * vec2(sin(uTime * 1.3 + aFlake.z), cos(uTime * 1.1 + aFlake.z * 1.7));
  vec3 from = mod(at - cameraPosition + uBox * 0.5, uBox) - uBox * 0.5;
  vec4 seen = viewMatrix * vec4(cameraPosition + from, 1.0);
  float away = length(from);
  gl_Position = projectionMatrix * seen;
  float pixels = aFlake.x * projectionMatrix[1][1] * uHeight * 0.5 / max(0.05, -seen.z);
  // Smaller than two pixels a flake would sparkle: it gets fainter instead.
  gl_PointSize = clamp(pixels, 2.0, 26.0);
  float small = min(1.0, pixels / 2.0);
  vAlpha = step(float(gl_VertexID), uLast) * small * smoothstep(0.35, 1.0, away) * (1.0 - smoothstep(0.7, 1.0, away / (uBox.x * 0.5)));
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
varying float vAlpha;
void main() {
  float edge = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(uColor, vAlpha * 0.9 * (1.0 - smoothstep(0.35, 1.0, edge)));
}`;

/** Snow in the air, from the `start` or, with 0, only once a shower comes. Each picture has flakes of its own around its camera, all worked out on the graphics card. */
export const snowfall = (root: THREE.Object3D, count: number, color: THREE.ColorRepresentation, start = 1): Snowfall => {
  if (count === 0) return { update: () => undefined, dispose: () => undefined };
  const rng = createRng(77 + count);
  const places = new Float32Array(count * 3);
  const flakes = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    places.set([rng.next(), rng.next(), rng.next()], i * 3);
    // Size, speed of falling and where it is in its sway.
    const size = rng.range(0.014, 0.034);
    flakes.set([size, 0.45 + size * 14 + rng.range(0, 0.2), rng.range(0, 6.28)], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(places, 3));
  geometry.setAttribute('aFlake', new THREE.BufferAttribute(flakes, 3));
  const uTime = new THREE.Uniform(0);
  const uLast = new THREE.Uniform(count * start);
  const uHeight = new THREE.Uniform(1080);
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { uTime, uLast, uHeight, uBox: new THREE.Uniform(new THREE.Vector3(...BOX)), uColor: new THREE.Uniform(new THREE.Color(color)) },
    transparent: true,
    depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'snow';
  points.visible = start > 0;
  points.frustumCulled = false;
  points.renderOrder = 4;
  const viewport = new THREE.Vector4();
  points.onBeforeRender = (renderer) => {
    uHeight.value = renderer.getCurrentViewport(viewport).w;
    material.uniformsNeedUpdate = true;
  };
  root.add(points);
  return {
    update: (now, strength = 1) => {
      uTime.value = now;
      // It starts and stops gently, however seldom the race looks at the sky.
      uLast.value += (strength * count - uLast.value) * 0.02;
      points.visible = uLast.value > 1;
    },
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
};
