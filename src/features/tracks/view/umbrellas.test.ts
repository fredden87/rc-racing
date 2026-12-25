import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createUmbrellas } from './umbrellas';

describe('umbrellas', () => {
  it('go up one after the other when it rains, and stay up', () => {
    const root = new THREE.Group();
    const umbrellas = createUmbrellas();
    for (let i = 0; i < 10; i++) umbrellas.add(new THREE.Vector3(i, 2, 0), new THREE.Vector3(0, -1, 0), 1, i / 10);
    umbrellas.finish(root);
    const mesh = root.children[0] as THREE.InstancedMesh;
    const widths = (): number[] => {
      const m = new THREE.Matrix4();
      return Array.from({ length: 10 }, (_, i) => {
        mesh.getMatrixAt(i, m);
        return new THREE.Vector3().setFromMatrixScale(m).x;
      });
    };
    umbrellas.update(1, 0);
    expect(Math.max(...widths())).toBeLessThan(0.2);
    for (let i = 0; i < 20; i++) umbrellas.update(0.1, 0.6);
    const open = widths().filter((w) => w > 0.95).length;
    expect(open).toBeGreaterThan(1);
    expect(open).toBeLessThan(9);
    for (let i = 0; i < 20; i++) umbrellas.update(0.1, 1);
    expect(Math.min(...widths())).toBeGreaterThan(0.95);
  });
});
