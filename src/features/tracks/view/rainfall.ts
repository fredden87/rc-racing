import * as THREE from 'three';
import { createRng } from '@/shared';

/** Width, height and depth in metres of the piece of rain that goes along with whoever looks. */
const BOX = [14, 6, 14] as const;
const DROPS = 7500;
/** Metres a second a drop falls, and what the wind makes of it sideways. */
const FALL = 7.5;
const DRIFT = [0.9, 0.35] as const;
/** Seconds of its way that the eye sees as one streak. */
const BLUR = 0.022;

const VERTEX = /* glsl */ `
uniform float uTime;
uniform float uRain;
uniform float uHeight;
uniform vec3 uBox;
uniform vec3 uFall;
attribute vec2 aDrop;
varying float vAlpha;
varying vec2 vAcross;
void main() {
  // As with the snow every drop has its place in the world, and the box picks the repeat that is near.
  vec3 at = position * uBox + uFall * uTime * aDrop.y;
  vec3 from = mod(at - cameraPosition + uBox * 0.5, uBox) - uBox * 0.5;
  vec4 low = viewMatrix * vec4(cameraPosition + from, 1.0);
  vec3 way = (viewMatrix * vec4(uFall * ${BLUR.toFixed(3)}, 0.0)).xyz;
  float end = float(gl_VertexID / 2 % 2);
  float side = float(gl_VertexID % 2) * 2.0 - 1.0;
  vec3 spot = low.xyz - way * end;
  vec3 across = normalize(cross(way, spot));
  float reach = max(0.05, -low.z);
  // A drop is 3 mm wide. Thinner than a pixel and a half it gets fainter instead.
  float pixels = 0.003 * projectionMatrix[1][1] * uHeight * 0.5 / reach;
  float wide = max(1.0, 1.5 / pixels);
  spot += across * side * 0.0015 * wide;
  gl_Position = projectionMatrix * vec4(spot, 1.0);
  float away = length(from);
  // The harder it rains, the more of the drops are there.
  float there = step(aDrop.x, uRain);
  vAlpha = there * smoothstep(0.5, 1.2, away) * (1.0 - smoothstep(0.65, 1.0, away / (uBox.x * 0.5))) / sqrt(wide);
  vAcross = vec2(side, end);
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
varying float vAlpha;
varying vec2 vAcross;
void main() {
  float ends = smoothstep(0.0, 0.3, vAcross.y) * smoothstep(1.0, 0.6, vAcross.y);
  gl_FragColor = vec4(uColor, vAlpha * 0.62 * (1.0 - vAcross.x * vAcross.x) * ends);
}`;

export interface Rainfall {
  /** `rain` is 0..1 how hard it comes down, `light` the colour of the air. */
  update(now: number, rain: number, light: THREE.Color): void;
  dispose(): void;
}

/** Rain in the air, worked out on the graphics card like the snow. Nothing is drawn while it stays dry. */
export const rainfall = (root: THREE.Object3D): Rainfall => {
  const rng = createRng(78);
  const places = new Float32Array(DROPS * 12);
  const drops = new Float32Array(DROPS * 8);
  const index = new Uint16Array(DROPS * 6);
  for (let i = 0; i < DROPS; i++) {
    const at = [rng.next(), rng.next(), rng.next()];
    // From which strength on it falls, and how fast.
    const drop = [rng.next(), rng.range(0.85, 1.15)];
    for (let k = 0; k < 4; k++) {
      places.set(at, i * 12 + k * 3);
      drops.set(drop, i * 8 + k * 2);
    }
    const v = i * 4;
    index.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], i * 6);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(places, 3));
  geometry.setAttribute('aDrop', new THREE.BufferAttribute(drops, 2));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  const uTime = new THREE.Uniform(0);
  const uRain = new THREE.Uniform(0);
  const uHeight = new THREE.Uniform(1080);
  const uColor = new THREE.Uniform(new THREE.Color());
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { uTime, uRain, uHeight, uColor, uBox: new THREE.Uniform(new THREE.Vector3(...BOX)), uFall: new THREE.Uniform(new THREE.Vector3(DRIFT[0], -FALL, DRIFT[1])) },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'rain';
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  const viewport = new THREE.Vector4();
  mesh.onBeforeRender = (renderer) => {
    uHeight.value = renderer.getCurrentViewport(viewport).w;
    material.uniformsNeedUpdate = true;
  };
  root.add(mesh);
  return {
    update: (now, rain, light) => {
      uTime.value = now;
      // Showers come and go gently, however seldom the race looks at the sky.
      uRain.value += (rain - uRain.value) * 0.02;
      // Drops are lit from all round and look brighter than the haze behind them.
      uColor.value.copy(light).lerp(WHITE, 0.45);
      mesh.visible = uRain.value > 0.004;
    },
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
};
const WHITE = new THREE.Color(1, 1, 1);
