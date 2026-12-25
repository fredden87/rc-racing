import * as THREE from 'three';
import { createRng } from '@/shared';
import type { podiumOf } from '../furniture';
import type { Pose } from './people';
import { cupAt, figure, randomLook } from './people';
import { Builder, createShapes } from './kit';

/** Somebody on the podium: `face` always gives the same person, `shirt` is a hex colour. */
export interface Winner {
  readonly face: number;
  readonly shirt: string;
}

export interface Winners {
  /** Winner first, at most three. A champion gets the big cup. */
  crown(winners: readonly Winner[], champion?: boolean): void;
  update(dt: number): void;
  /** The poses nobody holds right now are not in the scene, so they are freed here. */
  dispose(): void;
}

const FRAMES = 10;
/** What first, second and third do, and how long one round of it takes, s. */
const JOY: readonly { readonly pose: Pose; readonly seconds: number }[] = [
  { pose: 'win', seconds: 1.1 },
  { pose: 'cheer', seconds: 0.9 },
  { pose: 'clap', seconds: 0.75 },
];
/** They stand at the back of their step, the car lies in front of their feet. */
const BEHIND = 0.2;

const cup = (): THREE.BufferGeometry => {
  const profile = [[0, 0], [0.055, 0], [0.055, 0.012], [0.014, 0.03], [0.012, 0.075], [0.03, 0.09], [0.066, 0.13], [0.078, 0.2], [0.085, 0.235], [0.078, 0.235], [0.068, 0.2], [0.05, 0.13], [0, 0.11]] as const;
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 24);
};

/** The first three on the podium. They are made when they are called: the podium stays empty in most sessions. */
export const createWinners = (podium: ReturnType<typeof podiumOf>, root: THREE.Object3D): Winners => {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const gold = new THREE.MeshStandardMaterial({ color: '#e0ab35', roughness: 0.2, metalness: 0.95 });
  const group = new THREE.Group();
  root.add(group);
  const trophy = new THREE.Mesh(cup(), gold);
  trophy.castShadow = true;
  let people: { readonly mesh: THREE.Mesh; readonly frames: readonly THREE.BufferGeometry[]; readonly seconds: number }[] = [];
  let clock = 0;

  const clear = (): void => {
    for (const p of people) for (const g of p.frames) g.dispose();
    people = [];
    group.clear();
  };
  const pose = (): void => {
    people.forEach((p, i) => {
      const phase = (clock / p.seconds) % 1;
      p.mesh.geometry = p.frames[Math.floor(phase * FRAMES) % FRAMES] ?? p.mesh.geometry;
      if (i > 0) return;
      const [up, ahead] = cupAt(Math.floor(phase * FRAMES) / FRAMES);
      trophy.position.set(p.mesh.position.x + Math.sin(p.mesh.rotation.y) * ahead, p.mesh.position.y + up - 0.02, p.mesh.position.z + Math.cos(p.mesh.rotation.y) * ahead);
    });
  };
  return {
    crown: (winners, champion = false) => {
      clear();
      trophy.scale.set(champion ? 1.35 : 1, champion ? 1.7 : 1, champion ? 1.35 : 1);
      if (!podium || winners.length === 0) return;
      const shapes = createShapes(2);
      people = winners.slice(0, JOY.length).map(({ face, shirt }, i) => {
        const { pose: joy, seconds } = JOY[i] ?? { pose: 'stand' as const, seconds: 1 };
        const step = podium.steps[i] ?? podium;
        const look = { ...randomLook(createRng(face)), shirt };
        const frames = Array.from({ length: FRAMES }, (_, n) => {
          const b = new Builder();
          figure(b, shapes, 0, 0, 0, 0, look, joy, 1, n / FRAMES);
          return b.geometry();
        });
        const mesh = new THREE.Mesh(frames[0], material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.position.set(step.x - Math.sin(podium.yaw) * BEHIND, step.y, step.z - Math.cos(podium.yaw) * BEHIND);
        mesh.rotation.y = podium.yaw;
        group.add(mesh);
        return { mesh, frames, seconds };
      });
      for (const shape of Object.values(shapes)) shape.dispose();
      group.add(trophy);
      clock = 0;
      pose();
    },
    update: (dt) => {
      if (people.length === 0 || dt <= 0) return;
      clock += dt;
      pose();
    },
    dispose: () => {
      clear();
      trophy.geometry.dispose();
      material.dispose();
      gold.dispose();
    },
  };
};
