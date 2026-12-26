import * as THREE from 'three';
import { clamp01, wrap } from '@/shared';
import type { Stage } from '@/shared/render';
import { canvasTexture } from '@/shared/render';
import type { LinePoint, Track } from '../types';

export interface DriftMarks {
  /** What the judges gave for each mark on this lap, null while it is still to come. */
  update(scores: readonly (number | null)[]): void;
  dispose(): void;
}

const POST = 0.24;
/** A zone is painted this wide, m, and in stripes this long. */
const BAND = 0.62;
const STRIPE = 0.36;
const NEXT = new THREE.Color('#ff6a1f');
const AHEAD = new THREE.Color('#f2ede0');
const MISSED = new THREE.Color('#5a5f66');
const FILLED = new THREE.Color('#57c98a');

/** The clipping points of a drift course, a soft numbered post each, and its zones, striped paint along the edge. */
export const createDriftMarks = (track: Track, stage: Stage): DriftMarks => {
  const marks = track.marks ?? [];
  const group = new THREE.Group();
  const pole = new THREE.CapsuleGeometry(0.016, POST - 0.032, 4, 10).translate(0, POST / 2, 0);
  const foot = new THREE.CylinderGeometry(0.045, 0.055, 0.012, 16).translate(0, 0.006, 0);
  const dark = new THREE.MeshStandardMaterial({ color: '#1c1f23', roughness: 0.7 });
  const waste: { dispose(): void }[] = [pole, foot, dark];
  const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  const { center, ground } = track;

  const number = (i: number): THREE.Mesh => {
    const map = canvasTexture(128, 128, (g) => {
      g.clearRect(0, 0, 128, 128);
      g.fillStyle = '#ffffff';
      g.font = '800 120px "Arial Narrow", Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(i + 1), 64, 70, 120);
    });
    const geometry = new THREE.PlaneGeometry(0.42, 0.42).rotateX(-Math.PI / 2);
    const paint = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, depthWrite: false });
    waste.push(map, geometry, paint);
    return new THREE.Mesh(geometry, paint);
  };

  const paints = marks.map((m, i) => {
    const sign = number(i);
    const tint = [sign.material as THREE.MeshStandardMaterial];
    center.at(m.from, p);
    // The number lies where a driver on the way there reads it, a little towards the middle.
    const inwards = m.out - (m.kind === 'clip' ? 0.42 : BAND + 0.3);
    const [x, z] = [p.x + p.tz * m.side * inwards, p.z - p.tx * m.side * inwards];
    sign.position.set(x, ground.heightAt(x, z) + 0.006, z);
    sign.rotation.y = Math.atan2(p.tx, p.tz) + Math.PI;
    sign.receiveShadow = true;
    group.add(sign);
    if (m.kind === 'clip') {
      const soft = new THREE.MeshStandardMaterial({ roughness: 0.45 });
      const node = new THREE.Group();
      const [px, pz] = [p.x + p.tz * m.side * m.out, p.z - p.tx * m.side * m.out];
      node.position.set(px, ground.heightAt(px, pz), pz);
      const stick = new THREE.Mesh(pole, soft);
      stick.castShadow = true;
      node.add(stick, new THREE.Mesh(foot, dark));
      group.add(node);
      waste.push(soft);
      tint.push(soft);
      return tint;
    }
    const long = wrap(m.to - m.from, center.length);
    const stripes = Math.round(long / STRIPE / 2);
    const at: number[] = [];
    for (let k = 0; k < stripes; k++) {
      const from = m.from + (k * long) / stripes;
      const corner = (s: number, out: number): number[] => {
        center.at(wrap(s, center.length), p);
        const [cx, cz] = [p.x + p.tz * m.side * out, p.z - p.tx * m.side * out];
        return [cx, ground.heightAt(cx, cz) + 0.005, cz];
      };
      // Slanted, as such stripes are.
      const [a, b] = [m.out - BAND, m.out - 0.05];
      const half = long / stripes / 2;
      const quad = [corner(from, a), corner(from + half, a), corner(from + half + 0.2, b), corner(from + 0.2, b)];
      const order = m.side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      for (const q of order) at.push(...(quad[q] ?? []));
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    geometry.computeVertexNormals();
    const paint = new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const band = new THREE.Mesh(geometry, paint);
    band.receiveShadow = true;
    group.add(band);
    waste.push(geometry, paint);
    tint.push(paint);
    return tint;
  });
  stage.scene.add(group);

  let shown = '';
  return {
    update: (scores) => {
      const key = scores.join();
      if (key === shown) return;
      shown = key;
      const next = scores.findIndex((s) => s === null);
      paints.forEach((tint, i) => {
        const score = scores[i] ?? null;
        for (const m of tint) {
          if (score === null) m.color.copy(i === next ? NEXT : AHEAD);
          else m.color.copy(MISSED).lerp(FILLED, clamp01(score));
        }
      });
    },
    dispose: () => {
      group.removeFromParent();
      for (const w of waste) w.dispose();
    },
  };
};
