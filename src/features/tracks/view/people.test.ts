import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createRng } from '@/shared';
import { Builder, createShapes } from './kit';
import type { Look, Pose } from './people';
import { figure, randomLook } from './people';

const shapes = createShapes();
const looks = ((): Look[] => {
  const rng = createRng(3);
  return Array.from({ length: 40 }, () => randomLook(rng));
})();

/** The points of somebody built on their own, and how large they are. */
const built = (look: Look, pose: Pose, scale = 1): { readonly box: THREE.Box3; readonly points: ArrayLike<number> } => {
  const b = new Builder();
  figure(b, shapes, 0, 0, 0, 0, look, pose, scale);
  const at = b.geometry().getAttribute('position') as THREE.BufferAttribute;
  return { box: new THREE.Box3().setFromBufferAttribute(at), points: at.array };
};

describe('people at the track', () => {
  it('are whole and on their feet in every pose', () => {
    for (const pose of ['stand', 'drive', 'kneel', 'sit', 'cheer', 'run', 'fuel', 'pack', 'win', 'clap', 'shelter', 'hold', 'haul', 'mark'] as const)
      for (const look of looks.slice(0, 12)) {
        const { box, points } = built(look, pose);
        expect(Array.prototype.every.call(points, Number.isFinite)).toBe(true);
        expect(box.min.y).toBeGreaterThan(-0.08);
        expect(box.min.y).toBeLessThan(0.12);
      }
  });

  it('are as tall as grown-ups, and differ in build', () => {
    // Drivers all hold their arms alike, so their width is that of the shoulders.
    const wide = looks.map((l) => built(l, 'drive').box).map((b) => b.max.x - b.min.x);
    for (const l of looks) expect(built(l, 'stand').box.max.y).toBeGreaterThan(1.7);
    for (const l of looks) expect(built(l, 'stand').box.max.y).toBeLessThan(1.95);
    expect(new Set(wide.map((w) => w.toFixed(2))).size).toBeGreaterThan(1);
  });

  it('gives children a larger head for their size', () => {
    for (const look of looks) expect(built(look, 'stand', 0.68).box.max.y).toBeGreaterThan(built(look, 'stand').box.max.y * 0.68 + 0.01);
  });
});
