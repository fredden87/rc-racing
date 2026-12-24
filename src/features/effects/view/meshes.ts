/** Instanced billboards for the particles and one growing ribbon mesh for the tyre marks. */
import * as THREE from 'three';
import type { Marks } from '../marks';
import type { Particles } from '../particles';

export type Sprite = 'puff' | 'chip' | 'spark';

/** Light the particles are seen in, shared by all of them and refreshed each frame. */
export interface Light {
  readonly sun: { value: THREE.Color };
  readonly ambient: { value: THREE.Color };
  readonly sunDirection: { value: THREE.Vector3 };
}

const VERTEX = /* glsl */ `
attribute vec3 aCenter;
attribute vec3 aVelocity;
attribute vec3 aColor;
attribute vec4 aData;
attribute vec2 aExtra;
uniform vec3 uSunDirection;
varying vec2 vUv;
varying vec3 vColor;
varying vec4 vLook;
varying float vToSun;
#include <fog_pars_vertex>

void main() {
  float size = aData.x;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec2 corner = position.xy;
#ifdef SPARK
  // A streak along the direction of flight.
  vec2 along = vec2(dot(aVelocity, right), dot(aVelocity, up));
  float speed = length(along);
  along = speed > 1e-4 ? along / speed : vec2(0.0, 1.0);
  // Same handedness as the screen, or the quad would face away and be culled.
  vec2 across = vec2(along.y, -along.x);
  float stretch = max(1.0, min(aExtra.y, speed * 3.0));
  vec2 offset = along * corner.y * size * stretch + across * corner.x * size;
#else
  float c = cos(aData.z);
  float s = sin(aData.z);
  vec2 shaped = vec2(corner.x, corner.y * aExtra.y);
  vec2 offset = vec2(c * shaped.x - s * shaped.y, s * shaped.x + c * shaped.y) * size;
#endif
  vec3 world = aCenter + right * offset.x + up * offset.y;
  vec4 mvPosition = viewMatrix * vec4(world, 1.0);
  vUv = corner * 2.0;
  vColor = aColor;
  // Alpha, seed, height of this corner above the ground in particle sizes, distance from the lens.
  vLook = vec4(aData.y, aData.w, (world.y - aExtra.x) / max(size, 1e-4), -mvPosition.z);
  vToSun = max(0.0, dot(normalize(aCenter - cameraPosition), uSunDirection));
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uSun;
uniform vec3 uAmbient;
varying vec2 vUv;
varying vec3 vColor;
varying vec4 vLook;
varying float vToSun;
#include <fog_pars_fragment>

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

void main() {
  float r = length(vUv);
  float seed = vLook.y * 40.0;
  vec3 color;
  float alpha = vLook.x;
#ifdef PUFF
  // Ragged and grainy, so it reads as dust and not as a ball of cotton.
  float cloud = noise(vUv * 2.2 + seed) * 0.65 + noise(vUv * 5.0 + seed * 1.7) * 0.35;
  float grain = noise(vUv * 14.0 + seed * 3.1);
  alpha *= smoothstep(1.0, 0.1, r + (0.55 - cloud) * 0.7) * (0.35 + cloud) * (0.65 + 0.7 * grain);
  // Fades into the ground instead of cutting it with a hard edge.
  alpha *= smoothstep(-0.06, 0.32, vLook.z);
  // Low sun shining through the cloud towards the lens.
  float through = pow(vToSun, 5.0) * 0.9;
  color = vColor * (uAmbient + uSun * (0.85 + 0.3 * vUv.y + through));
#endif
#ifdef CHIP
  alpha *= step(r + (noise(vUv * 3.0 + seed) - 0.5) * 0.6, 0.85);
  color = vColor * (uAmbient + uSun * (0.7 + 0.45 * vUv.y));
#endif
#ifdef SPARK
  alpha *= smoothstep(1.0, 0.2, abs(vUv.x)) * smoothstep(1.0, 0.3, abs(vUv.y));
  color = vColor;
#endif
  // Nothing may fill the lens when a camera sits in the dust.
  alpha *= smoothstep(0.06, 0.3, vLook.w);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(color, alpha);
  #include <fog_fragment>
}
`;

export interface ParticleMesh {
  readonly mesh: THREE.Mesh;
  /** Sends the pool's arrays to the GPU. */
  sync(): void;
  dispose(): void;
}

export const createParticleMesh = (pool: Particles, sprite: Sprite, light: Light): ParticleMesh => {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const streams = (
    [
      ['aCenter', pool.center, 3],
      ['aVelocity', pool.velocity, 3],
      ['aColor', pool.color, 3],
      ['aData', pool.data, 4],
      ['aExtra', pool.extra, 2],
    ] as const
  ).map(([name, array, size]) => {
    const attribute = new THREE.InstancedBufferAttribute(array, size);
    attribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, attribute);
    // Reused every frame; three empties the list after each upload.
    return { attribute, size, range: { start: 0, count: 0 } };
  });
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    defines: { [sprite.toUpperCase()]: '' },
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uSun: light.sun, uAmbient: light.ambient, uSunDirection: light.sunDirection },
    fog: true,
    transparent: true,
    depthWrite: false,
    blending: sprite === 'spark' ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = sprite === 'puff' ? 3 : 2;
  geometry.instanceCount = 0;

  return {
    mesh,
    sync: () => {
      const count = pool.count;
      geometry.instanceCount = count;
      mesh.visible = count > 0;
      if (count === 0) return;
      for (const s of streams) {
        s.range.count = count * s.size;
        s.attribute.updateRanges.length = 0;
        s.attribute.updateRanges.push(s.range);
        s.attribute.needsUpdate = true;
      }
    },
    dispose: () => {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
};

const MARK_VERTEX = /* glsl */ `
attribute vec4 aColor;
attribute vec2 aMeta;
uniform float uWritten;
uniform float uCapacity;
varying vec4 vColor;
varying vec2 vAcross;
varying vec2 vGround;
#include <fog_pars_vertex>

void main() {
  vec4 mvPosition = viewMatrix * vec4(position, 1.0);
  vColor = aColor;
  // The oldest third of the ring fades out before it is written over.
  vAcross = vec2(aMeta.x, 1.0 - smoothstep(0.65, 1.0, (uWritten - aMeta.y) / uCapacity));
  vGround = position.xz;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const MARK_FRAGMENT = /* glsl */ `
varying vec4 vColor;
varying vec2 vAcross;
varying vec2 vGround;
#include <fog_pars_fragment>

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

void main() {
  float edge = 1.0 - smoothstep(0.55, 1.0, abs(vAcross.x));
  // Tread pins: the mark is broken up at the scale of the rubber.
  float tread = 0.7 + 0.45 * hash(floor(vGround * 130.0));
  float strength = clamp(vColor.a * edge * tread * vAcross.y, 0.0, 1.0);
#ifdef USE_FOG
#ifdef FOG_EXP2
  strength *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
#else
  strength *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
#endif
#endif
  // Multiplied onto the ground, so shadows and light carry through the mark.
  gl_FragColor = vec4(mix(vec3(1.0), vColor.rgb, strength), 1.0);
}
`;

export interface MarkMesh {
  readonly mesh: THREE.Mesh;
  sync(): void;
  dispose(): void;
}

export const createMarkMesh = (marks: Marks): MarkMesh => {
  const geometry = new THREE.BufferGeometry();
  const index = new Uint32Array(marks.capacity * 6);
  // Seen from above the triangles run anticlockwise: old left, old right, new left / new left, old right, new right.
  for (let q = 0; q < marks.capacity; q++) index.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4 + 2, q * 4 + 1, q * 4 + 3], q * 6);
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  const streams = (
    [
      ['position', marks.position, 3],
      ['aColor', marks.color, 4],
      ['aMeta', marks.meta, 2],
    ] as const
  ).map(([name, array, size]) => {
    const attribute = new THREE.BufferAttribute(array, size);
    attribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, attribute);
    return { attribute, stride: size * 4, ranges: [{ start: 0, count: 0 }, { start: 0, count: 0 }] };
  });
  const material = new THREE.ShaderMaterial({
    vertexShader: MARK_VERTEX,
    fragmentShader: MARK_FRAGMENT,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uWritten: { value: 0 }, uCapacity: { value: marks.capacity } },
    fog: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
    blending: THREE.CustomBlending,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcColorFactor,
    // Leave the target's alpha alone.
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  // Before the dust, which floats above the marks.
  mesh.renderOrder = 1;
  geometry.setDrawRange(0, 0);
  let sent = 0;

  return {
    mesh,
    sync: () => {
      const written = marks.written;
      if (written === sent) return;
      const fresh = Math.min(written - sent, marks.capacity);
      const from = (written - fresh) % marks.capacity;
      const first = Math.min(fresh, marks.capacity - from);
      for (const s of streams) {
        const [a, b] = s.ranges as [{ start: number; count: number }, { start: number; count: number }];
        s.attribute.updateRanges.length = 0;
        a.start = from * s.stride;
        a.count = first * s.stride;
        s.attribute.updateRanges.push(a);
        if (fresh > first) {
          // Wrapped round: the rest is at the start of the ring.
          b.start = 0;
          b.count = (fresh - first) * s.stride;
          s.attribute.updateRanges.push(b);
        }
        s.attribute.needsUpdate = true;
      }
      sent = written;
      geometry.setDrawRange(0, Math.min(written, marks.capacity) * 6);
      (material.uniforms['uWritten'] as { value: number }).value = written;
    },
    dispose: () => {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
};
