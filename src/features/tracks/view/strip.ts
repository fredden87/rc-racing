import * as THREE from 'three';
import type { Stage } from '@/shared/render';
import { canvasTexture } from '@/shared/render';
import { treeSpot } from '../strip';
import type { Track } from '../types';
import { Builder, createShapes, dropShapes, linePoint } from './kit';

/** What one lane shows: its lamps from the top, and the figures on its board over the finish. */
export interface LaneSign {
  /** Which of the three amber lights is on, -1 for none. */
  readonly amber: number;
  readonly green: boolean;
  readonly red: boolean;
  /** Time and speed, once the car is home. */
  readonly time: string;
  readonly speed: string;
  readonly won: boolean;
}

export interface StripLights {
  update(lanes: readonly [LaneSign, LaneSign]): void;
  dispose(): void;
}

const LAMPS = ['amber', 'amber', 'amber', 'green', 'red'] as const;
const COLOUR = { amber: '#ffa51e', green: '#2cff6a', red: '#ff2a1c' } as const;
/** Height of the top lamp, the step to the next one, and how far from the pole they sit, m. */
const TOP = 0.86;
const STEP = 0.12;
const ASIDE = 0.1;
const BOARD = { wide: 1.5, high: 0.62, up: 2.55 } as const;

/** The start tree between the lanes, and the boards over the finish. */
export const createStripLights = (track: Track, stage: Stage): StripLights => {
  const { strip: length = 0, width } = track.def;
  const group = new THREE.Group();
  const shapes = createShapes();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const keep = <G extends THREE.BufferGeometry, M extends THREE.Material>(geometry: G, material: M): THREE.Mesh<G, M> => {
    if (!geometries.includes(geometry)) geometries.push(geometry);
    if (!materials.includes(material)) materials.push(material);
    const mesh = new THREE.Mesh(geometry, material);
    group.add(mesh);
    return mesh;
  };
  const steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.35 });
  const body = new Builder();

  const at = treeSpot(track);
  const y = track.ground.heightAt(at.x, at.z);
  body.frame(at.x, y, at.z, at.yaw);
  body.part(shapes.box, '#24272d', 0, 0.03, 0, 0.22, 0.06, 0.22);
  body.part(shapes.box, '#15171b', 0, TOP / 2 + 0.05, 0, 0.09, TOP + 0.1, 0.06);
  body.part(shapes.box, '#f26a1b', 0, TOP + 0.13, 0, 0.3, 0.05, 0.06);
  // Lamps look back at the cars that wait: local +z is the way they will go.
  const disc = new THREE.CircleGeometry(0.043, 18);
  const lamps = [1, -1].map((side) =>
    LAMPS.map((kind, i) => {
      const up = TOP - i * STEP;
      body.part(shapes.wheel, '#0d0e10', side * ASIDE, up, 0, 0.056, 0.07, 0.056, Math.PI / 2);
      const lens = keep(disc, new THREE.MeshBasicMaterial({ color: '#000' }));
      lens.position.set(side * ASIDE, up, -0.037).applyAxisAngle(new THREE.Vector3(0, 1, 0), at.yaw).add(new THREE.Vector3(at.x, y, at.z));
      lens.rotation.y = at.yaw + Math.PI;
      return { lens, lit: new THREE.Color(COLOUR[kind]).multiplyScalar(5), dark: new THREE.Color(COLOUR[kind]).multiplyScalar(0.05), on: null as boolean | null };
    }),
  );

  // A portal over the finish carries a board for each lane.
  const end = track.center.at(track.startS + length, linePoint());
  const floor = track.ground.heightAt(end.x, end.z);
  const yaw = Math.atan2(end.tx, end.tz);
  body.frame(end.x, floor, end.z, yaw);
  const leg = width / 2 + 0.55;
  for (const side of [leg, -leg]) {
    body.part(shapes.box, '#3a3d44', side, 0.05, 0, 0.36, 0.1, 0.36);
    body.part(shapes.box, '#aeb3ba', side, BOARD.up / 2 + 0.2, 0, 0.07, BOARD.up + 0.4, 0.07);
  }
  for (const up of [BOARD.up - 0.38, BOARD.up + 0.38]) body.part(shapes.box, '#aeb3ba', 0, up, 0.02, leg * 2, 0.05, 0.05);
  const boards = [1, -1].map((side) => {
    let shown = '';
    let now: LaneSign | null = null;
    const texture = canvasTexture(480, 200, (g) => {
      g.fillStyle = '#0c0f13';
      g.fillRect(0, 0, 480, 200);
    });
    const panel = keep(new THREE.PlaneGeometry(BOARD.wide, BOARD.high), new THREE.MeshBasicMaterial({ map: texture }));
    panel.position.set(end.x + end.tz * side * (width / 4 + 0.14), floor + BOARD.up, end.z - end.tx * side * (width / 4 + 0.14)).addScaledVector(new THREE.Vector3(end.tx, 0, end.tz), -0.05);
    panel.rotation.y = yaw + Math.PI;
    const draw = (): void => {
      const g = (texture.image as HTMLCanvasElement).getContext('2d');
      if (!g || !now) return;
      g.fillStyle = now.won ? '#f26a1b' : '#0c0f13';
      g.fillRect(0, 0, 480, 200);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = now.won ? '#0c0f13' : now.red ? '#ff5a48' : '#ffb43c';
      g.font = '800 124px "Arial Narrow", Arial, sans-serif';
      g.fillText(now.time, 240, 76, 440);
      g.font = '700 52px "Arial Narrow", Arial, sans-serif';
      g.fillText(now.speed, 240, 162, 440);
      texture.needsUpdate = true;
    };
    return {
      show: (sign: LaneSign): void => {
        const key = `${sign.time}|${sign.speed}|${sign.won}|${sign.red}`;
        if (key === shown) return;
        shown = key;
        now = sign;
        draw();
      },
      texture,
    };
  });

  const frame = keep(body.geometry(), steel);
  frame.castShadow = true;
  frame.receiveShadow = true;
  dropShapes(shapes);
  stage.scene.add(group);
  return {
    update: (lanes) => {
      lanes.forEach((sign, i) => {
        lamps[i]?.forEach((lamp, k) => {
          const on = k < 3 ? sign.amber === k : k === 3 ? sign.green : sign.red;
          if (on === lamp.on) return;
          lamp.on = on;
          (lamp.lens.material as THREE.MeshBasicMaterial).color.copy(on ? lamp.lit : lamp.dark);
        });
        boards[i]?.show(sign);
      });
    },
    dispose: () => {
      group.removeFromParent();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const b of boards) b.texture.dispose();
    },
  };
};
