import * as THREE from 'three';
import { clamp01 } from '@/shared';
import { Builder } from './kit';
import type { Shapes } from './kit';
import { figure, remoteFigure, STICK } from './people';
import type { Look, Pose } from './people';
import { createUmbrellas } from './umbrellas';

/** The onlookers of a venue. Whoever is roused gets up for a moment, everybody at a time of their own. */
export interface Spectators {
  /** Somebody at a place, who when roused steps `forward` metres to get up from a seat. `remote` is for those nobody sees from close by. */
  add(x: number, y: number, z: number, yaw: number, look: Look, seated: boolean, scale: number, roll: number, remote?: boolean): void;
  finish(root: THREE.Object3D): void;
  /** 0..1: how many get up, and for how long. */
  cheer(strength: number): void;
  update(dt: number, rain: number): void;
}

/** Metres from the middle of a seat to where its owner stands up. */
const UP_FROM_SEAT = 0.34;
const RISE = 3.2;
const SETTLE = 0.42;
/** How roused the crowd is when the first gets up. */
const FIRST_UP = 0.08;
/** Share of the people on their feet who bring an umbrella when rain is forecast. */
const PREPARED = 0.65;

/** Sides of the ground the crowd is sorted by, so that those behind the camera are not drawn. People face the track. */
const SIDES = 4;

/** Figures that are drawn together: of one side, and either all at rest or all roused. */
class Block {
  readonly builder = new Builder();
  readonly fans: number[] = [];
}

// x: when this person gets up, below 0 for the figure that is up; y: beat of their own; z: height of their feet.
const VERTEX = /* glsl */ `
bool up = aFan.x < 0.0;
bool shown = up ? uCheer.x > -aFan.x : uCheer.x <= aFan.x;
if (!shown) transformed = vec3(0.0, -400.0, 0.0);
else if (up) {
  float beat = uCheer.y * (5.5 + 2.5 * aFan.y) + aFan.y * 40.0;
  float reach = max(0.0, transformed.y - aFan.z - 1.2);
  transformed.y += 0.09 * abs(sin(beat));
  transformed.xz += vec2(0.16, 0.12) * sin(beat * 0.5) * reach;
}
`;

/** `rainComing` lets some bring umbrellas. Without `shadows` a full house costs half as much, where nobody would see them. */
export const createSpectators = (shapes: Shapes, rainComing = false, shadows = true): Spectators => {
  const umbrellas = createUmbrellas();
  const tip = new THREE.Vector3();
  const down = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const blocks = Array.from({ length: SIDES * 2 }, () => new Block());
  const roused: THREE.Mesh[] = [];
  const uCheer = { value: new THREE.Vector2(0, 0) };
  let level = 0;
  let target = 0;
  let hold = 0;

  const moving = <M extends THREE.Material>(material: M, key: string): M => {
    material.onBeforeCompile = (shader) => {
      shader.uniforms['uCheer'] = uCheer;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aFan;\nuniform vec2 uCheer;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX}`);
    };
    material.customProgramCacheKey = () => key;
    return material;
  };
  const place = (x: number, y: number, z: number, yaw: number, look: Look, pose: Pose, scale: number, when: number, beat: number, remote: boolean): void => {
    const side = ((Math.round((yaw / (Math.PI * 2)) * SIDES) % SIDES) + SIDES) % SIDES;
    const { builder, fans } = blocks[side + (when < 0 ? SIDES : 0)] as Block;
    if (remote) remoteFigure(builder, shapes, x, y, z, yaw, look, pose === 'sit' ? 'sit' : 'cheer', scale, beat);
    else figure(builder, shapes, x, y, z, yaw, look, pose, scale, beat);
    while (fans.length < builder.count * 3) fans.push(when, beat, y);
  };

  return {
    add: (x, y, z, yaw, look, seated, scale, roll, remote = false) => {
      // From the keen ones to those who only get up for a win.
      const when = FIRST_UP + 0.84 * roll;
      const beat = (roll * 97.31) % 1;
      // Those who listened to the forecast. With an umbrella in hand nobody jumps about.
      if (rainComing && !seated && beat < PREPARED) {
        place(x, y, z, yaw, look, 'shelter', scale, 2, beat, false);
        const [grip, top] = STICK;
        tip.set(...top);
        down.set(...grip).sub(tip).normalize().applyAxisAngle(up, yaw);
        umbrellas.add(tip.multiplyScalar(scale).applyAxisAngle(up, yaw).add(down.clone().multiplyScalar(-0.03)).add(new THREE.Vector3(x, y, z)), down, scale, beat / PREPARED);
        return;
      }
      place(x, y, z, yaw, look, seated ? 'sit' : 'stand', scale, when, beat, remote);
      const step = seated ? UP_FROM_SEAT : 0;
      place(x + Math.sin(yaw) * step, y, z + Math.cos(yaw) * step, yaw, look, beat < 0.4 ? 'win' : beat < 0.75 ? 'cheer' : 'clap', scale, -when, beat, remote);
    },
    finish: (root) => {
      umbrellas.finish(root);
      const material = moving(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 }), 'tenths-fans');
      const depth = shadows ? moving(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 'tenths-fans-depth') : null;
      blocks.forEach(({ builder, fans }, i) => {
        if (builder.empty) return;
        const geometry = builder.geometry();
        geometry.setAttribute('aFan', new THREE.Float32BufferAttribute(fans, 3));
        fans.length = 0;
        const mesh = new THREE.Mesh(geometry, material);
        if (depth) mesh.customDepthMaterial = depth;
        mesh.castShadow = shadows;
        mesh.receiveShadow = true;
        // Drawn once whatever the camera sees, so that the first cheer does not have to wait for the graphics card.
        mesh.frustumCulled = false;
        mesh.onAfterRender = () => {
          mesh.frustumCulled = true;
          mesh.onAfterRender = () => undefined;
          if (i >= SIDES) roused.push(mesh);
        };
        root.add(mesh);
      });
    },
    cheer: (strength) => {
      target = Math.max(target, clamp01(strength));
      hold = Math.max(hold, 1 + strength * 2.5);
    },
    update: (dt, rain) => {
      umbrellas.update(dt, rain);
      hold = Math.max(0, hold - dt);
      if (hold === 0) target = 0;
      level = target > level ? Math.min(target, level + RISE * dt) : Math.max(target, level - SETTLE * dt);
      for (const mesh of roused) mesh.visible = level > FIRST_UP;
      uCheer.value.set(level, (uCheer.value.y + dt) % 600);
    },
  };
};
