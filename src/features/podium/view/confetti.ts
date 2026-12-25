import * as THREE from 'three';
import type { podiumOf, Track } from '@/features/tracks';

/** Two paper cannons beside the podium. One mesh, and the way of every piece is worked out in the shader. */
export interface Confetti {
  /** Another salvo. What lies on the ground from the last one stays until its pieces are needed again. */
  fire(): void;
  update(dt: number): void;
  clear(): void;
  dispose(): void;
}

const SALVOS = 3;
const PIECES = 420;
const COLOURS = ['#ff6a1a', '#f3efe4', '#e0ab35', '#2f6fb3', '#d8432e'] as const;
/** Paper brakes at once and then sinks slowly: how fast it loses its speed, 1/s, and its sinking, m/s. */
const DRAG = 3.2;
const SINK = 0.85;
/** Metres from the middle of the podium to a cannon. */
const ASIDE = 1.75;

// aWay: velocity and how long after the shot; aEnd: height it lands at, turning speed, salvo, spin at the start.
const PLACE = /* glsl */ `
float since = uShot[int(aEnd.z + 0.5)] - aWay.w;
float coast = (1.0 - exp(-${DRAG.toFixed(2)} * max(since, 0.0))) / ${DRAG.toFixed(2)};
float high = (aWay.y + ${SINK.toFixed(2)}) * coast - ${SINK.toFixed(2)} * max(since, 0.0);
bool landed = aFrom.y + high <= aEnd.x;
float swing = landed ? 0.0 : 1.0;
float a = aEnd.w + aEnd.y * max(since, 0.0);
float tilt = swing * a;
vec3 paper = vec3(position.x, -position.z * sin(tilt), position.z * cos(tilt));
paper.xz = mat2(cos(aEnd.w), sin(aEnd.w), -sin(aEnd.w), cos(aEnd.w)) * paper.xz;
`;

export const createConfetti = (podium: NonNullable<ReturnType<typeof podiumOf>>, ground: Track['ground'], root: THREE.Object3D): Confetti => {
  const count = SALVOS * PIECES;
  const position = new Float32Array(count * 12);
  const from = new Float32Array(count * 12);
  const way = new Float32Array(count * 16);
  const end = new Float32Array(count * 16);
  const colour = new Float32Array(count * 12);
  const index: number[] = [];
  const paint = COLOURS.map((c) => new THREE.Color(c));
  const right = [Math.cos(podium.yaw), -Math.sin(podium.yaw)] as const;
  const ahead = [Math.sin(podium.yaw), Math.cos(podium.yaw)] as const;

  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const x = podium.x + right[0] * side * ASIDE - ahead[0] * 0.2;
    const z = podium.z + right[1] * side * ASIDE - ahead[1] * 0.2;
    const y = ground.heightAt(x, z) + 0.5;
    // Up and inwards, over the heads of the three, and a little to the viewer.
    const power = 0.45 + 0.55 * Math.sqrt(Math.random());
    const inwards = (1.2 + 6.4 * Math.random()) * power;
    const out = (-1.5 + 5.5 * Math.random()) * power;
    const vx = -right[0] * side * inwards + ahead[0] * out;
    const vz = -right[1] * side * inwards + ahead[1] * out;
    const vy = (8 + 4.5 * Math.random()) * power;
    // It has long lost its speed when it comes down, so that is where it lands.
    const landX = x + vx / DRAG;
    const landZ = z + vz / DRAG;
    const dx = landX - podium.x;
    const dz = landZ - podium.z;
    const step = Math.abs(dx * ahead[0] + dz * ahead[1]) < 0.45 ? podium.steps.find((s) => Math.abs((landX - s.x) * right[0] + (landZ - s.z) * right[1]) < 0.44) : undefined;
    const floor = (step ? step.y : ground.heightAt(landX, landZ)) + 0.006 + Math.random() * 0.006;
    const c = paint[Math.floor(Math.random() * paint.length)] ?? new THREE.Color();
    const late = Math.random() * 0.22;
    const turn = 5 + Math.random() * 9;
    const spin = Math.random() * 6.28;
    const salvo = Math.floor(i / PIECES);
    for (let k = 0; k < 4; k++) {
      const v = i * 4 + k;
      position.set([(k % 2 === 0 ? -1 : 1) * 0.011, 0, (k < 2 ? -1 : 1) * 0.026], v * 3);
      from.set([x, y, z], v * 3);
      way.set([vx, vy, vz, late], v * 4);
      end.set([floor, turn, salvo, spin], v * 4);
      colour.set([c.r, c.g, c.b], v * 3);
    }
    index.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 12).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setAttribute('aFrom', new THREE.BufferAttribute(from, 3));
  geometry.setAttribute('aWay', new THREE.BufferAttribute(way, 4));
  geometry.setAttribute('aEnd', new THREE.BufferAttribute(end, 4));
  geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  geometry.setIndex(index);

  const uShot = { value: new Array<number>(SALVOS).fill(-1) };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms['uShot'] = uShot;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec3 aFrom;\nattribute vec4 aWay;\nattribute vec4 aEnd;\nuniform float uShot[${SALVOS}];`)
      .replace(
        '#include <beginnormal_vertex>',
        `${PLACE}
vec3 objectNormal = vec3(0.0, cos(tilt), sin(tilt));
objectNormal.xz = mat2(cos(aEnd.w), sin(aEnd.w), -sin(aEnd.w), cos(aEnd.w)) * objectNormal.xz;`,
      )
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = since < 0.0 ? vec3(0.0, -400.0, 0.0) : paper + vec3(aFrom.x + aWay.x * coast, max(aFrom.y + high, aEnd.x), aFrom.z + aWay.z * coast) + swing * 0.05 * vec3(sin(a * 0.7), 0.0, cos(a * 0.6));`,
      );
  };
  material.customProgramCacheKey = () => 'tenths-confetti';
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.visible = false;
  root.add(mesh);
  let next = 0;

  return {
    fire: () => {
      uShot.value[next] = 0;
      next = (next + 1) % SALVOS;
      mesh.visible = true;
    },
    update: (dt) => {
      uShot.value.forEach((t, i) => {
        if (t >= 0) uShot.value[i] = t + dt;
      });
    },
    clear: () => {
      uShot.value.fill(-1);
      next = 0;
      mesh.visible = false;
    },
    dispose: () => {
      root.remove(mesh);
      geometry.dispose();
      material.dispose();
    },
  };
};
