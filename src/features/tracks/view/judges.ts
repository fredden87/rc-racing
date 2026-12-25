import * as THREE from 'three';
import { createRng } from '@/shared';
import type { Stage } from '@/shared/render';
import { canvasTexture } from '@/shared/render';
import { snows } from '../catalog';
import { PANEL } from '../furniture';
import type { Track } from '../types';
import { Builder, createShapes, dropShapes } from './kit';
import { CARD_HAND, chair, figure, randomLook } from './people';

export interface JudgesTables {
  /** At this second of the session the judges at a table hold up a card each, 0 to 10. */
  show(table: number, marks: readonly number[], at: number): void;
  /** Everybody as they were at this second, so that a replay shows the cards again. */
  update(time: number): void;
  dispose(): void;
}

const SEATS = [-0.8, 0, 0.8] as const;
const CARD = { wide: 0.42, high: 0.5 } as const;
const CARDS = 11;
/** How long a card stays up, and how much later than the one beside it each goes up, s. */
const UP = 3.4;
const LATER = 0.16;

/** The numbers 0 to 10 side by side, on card. */
const numbers = (): THREE.CanvasTexture =>
  canvasTexture(CARDS * 128, 154, (g) => {
    g.fillStyle = '#f3eee2';
    g.fillRect(0, 0, CARDS * 128, 154);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '800 118px "Arial Narrow", Arial, sans-serif';
    for (let n = 0; n < CARDS; n++) {
      g.fillStyle = '#f26a1b';
      g.fillRect(n * 128, 142, 128, 12);
      g.fillStyle = '#15181d';
      g.fillText(String(n), n * 128 + 64, 76, 112);
    }
  });

/** The tables with the judges of a show, where the track has them. */
export const createJudgesTables = (track: Track, stage: Stage): JudgesTables => {
  const shapes = createShapes(1, snows(track.def));
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const texture = numbers();
  const paper = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.7, side: THREE.DoubleSide });
  const geometries: THREE.BufferGeometry[] = [];
  const group = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, by: THREE.Material, parent: THREE.Object3D): THREE.Mesh => {
    geometries.push(geometry);
    const mesh = new THREE.Mesh(geometry, by);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const tables = track.furniture
    .filter((f) => f.kind === 'judges')
    .map((f, t) => {
      const place = new THREE.Group();
      place.position.set(f.x, track.ground.heightAt(f.x, f.z), f.z);
      place.rotation.y = f.yaw;
      group.add(place);
      const b = new Builder();
      b.frame(0, 0, 0, 0);
      // A trestle table under a cloth that hangs to the ground in front.
      b.part(shapes.box, '#1d232b', 0, PANEL.high - 0.015, 0, PANEL.wide, 0.03, PANEL.deep);
      b.part(shapes.box, '#1d232b', 0, PANEL.high / 2, PANEL.deep / 2 - 0.01, PANEL.wide, PANEL.high, 0.02);
      b.part(shapes.box, '#f26a1b', 0, PANEL.high - 0.12, PANEL.deep / 2 + 0.002, PANEL.wide, 0.07, 0.02);
      for (const side of [-1, 1]) b.part(shapes.box, '#1d232b', side * (PANEL.wide / 2 - 0.01), PANEL.high / 2, 0, 0.02, PANEL.high, PANEL.deep);
      const rng = createRng(track.def.seed * 31 + t);
      const seats = SEATS.map((x) => {
        chair(b, shapes, x, 0, -PANEL.seats, 0, '#2d5f8f');
        b.frame(x, PANEL.high, 0, rng.range(-0.2, 0.2));
        b.part(shapes.box, '#ece6d8', 0.12, 0.004, 0.02, 0.21, 0.006, 0.29);
        b.part(shapes.rod, '#e8e4da', -0.2, 0.05, 0.05, 0.036, 0.1, 0.036);
        const look = randomLook(rng);
        const draw = (pose: 'sit' | 'mark'): THREE.BufferGeometry => {
          const body = new Builder();
          figure(body, shapes, 0, 0, 0, 0, look, pose);
          return body.geometry();
        };
        const sitting = draw('sit');
        const marking = draw('mark');
        geometries.push(marking);
        const person = add(sitting, material, place);
        person.position.set(x, 0, -PANEL.seats);
        const card = add(new THREE.PlaneGeometry(CARD.wide, CARD.high), paper, place);
        card.position.set(x + CARD_HAND[0], CARD_HAND[1] + CARD.high / 2 + 0.02, CARD_HAND[2] - PANEL.seats + 0.03);
        card.visible = false;
        return { person, card, sitting, marking };
      });
      add(b.geometry(), material, place);
      return { seats, verdicts: [] as { readonly at: number; readonly marks: readonly number[] }[], drawn: -1 };
    });
  dropShapes(shapes);
  stage.scene.add(group);

  return {
    show: (table, marks, at) => {
      tables[table]?.verdicts.push({ at, marks });
    },
    update: (time) => {
      for (const t of tables) {
        const latest = t.verdicts.findLastIndex((v) => v.at <= time);
        const verdict = t.verdicts[latest];
        const since = verdict ? time - verdict.at : Infinity;
        if (verdict && latest !== t.drawn) {
          t.drawn = latest;
          t.seats.forEach(({ card }, i) => {
            const n = Math.max(0, Math.min(CARDS - 1, Math.round(verdict.marks[i] ?? 0)));
            const uv = card.geometry.getAttribute('uv') as THREE.BufferAttribute;
            for (let v = 0; v < 4; v++) uv.setX(v, (n + (v % 2)) / CARDS);
            uv.needsUpdate = true;
          });
        }
        t.seats.forEach(({ person, card, sitting, marking }, i) => {
          const up = since > i * LATER && since < UP + i * LATER;
          card.visible = up;
          person.geometry = up ? marking : sitting;
        });
      }
    },
    dispose: () => {
      group.removeFromParent();
      for (const g of geometries) g.dispose();
      material.dispose();
      paper.dispose();
      texture.dispose();
    },
  };
};
