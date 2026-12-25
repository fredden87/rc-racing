import * as THREE from 'three';
import { createRng } from '@/shared';
import type { Stage } from '@/shared/render';
import { snows } from '../catalog';
import type { Track } from '../types';
import type { Shapes } from './kit';
import { Builder, createShapes, dropShapes } from './kit';
import type { Pose } from './people';
import { figure, HELD_AHEAD, HELD_AT, randomLook } from './people';

const RUN_FRAMES = 10;

/** Turn marshals wear a vest and cap in orange, somebody who plays one in yellow. */
const ORANGE = '#ff7a1a';
const YELLOW = '#dbe52a';
const drawer = (shapes: Shapes, seed: number, vest: string) => {
  const look = { ...randomLook(createRng(seed)), vest, cap: vest, pants: '#242831' };
  return (pose: Pose, phase = 0): THREE.BufferGeometry => {
    const builder = new Builder();
    figure(builder, shapes, 0, 0, 0, 0, look, pose, 1, phase);
    return builder.geometry();
  };
};
const cycle = (draw: ReturnType<typeof drawer>, pose: Pose): THREE.BufferGeometry[] => Array.from({ length: RUN_FRAMES }, (_, i) => draw(pose, i / RUN_FRAMES));

export const frameOf = (frames: readonly THREE.BufferGeometry[], phase: number): THREE.BufferGeometry => frames[Math.floor(phase * frames.length) % frames.length] as THREE.BufferGeometry;

export const marshalPoses = (shapes: Shapes, seed: number) => {
  const draw = drawer(shapes, seed, ORANGE);
  return { standing: draw('stand'), kneeling: draw('kneel'), running: cycle(draw, 'run') };
};

/** A turn marshal somebody plays: the figure alone, moved from outside. */
export interface MarshalFigure {
  readonly group: THREE.Group;
  /** Where the floor of a car in the hands is, from between the feet: up and ahead. */
  readonly hands: { readonly up: number; readonly ahead: number };
  pose(pose: 'stand' | 'run' | 'kneel' | 'hold' | 'haul', phase: number): void;
  dispose(): void;
}

export const createMarshalFigure = (track: Track, stage: Stage): MarshalFigure => {
  const shapes = createShapes(1, snows(track.def));
  const draw = drawer(shapes, track.def.seed + 901, YELLOW);
  const still = { stand: draw('stand'), kneel: draw('kneel'), hold: draw('hold') };
  const moving = { run: cycle(draw, 'run'), haul: cycle(draw, 'haul') };
  dropShapes(shapes);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const body = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>(still.stand, material);
  body.castShadow = true;
  body.receiveShadow = true;
  const group = new THREE.Group();
  group.add(body);
  stage.scene.add(group);
  return {
    group,
    hands: { up: HELD_AT, ahead: HELD_AHEAD },
    pose: (pose, phase) => {
      body.geometry = pose === 'run' || pose === 'haul' ? frameOf(moving[pose], phase) : still[pose];
    },
    dispose: () => {
      group.removeFromParent();
      material.dispose();
      for (const g of [...Object.values(still), ...moving.run, ...moving.haul]) g.dispose();
    },
  };
};
