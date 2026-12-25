import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { rainfall } from './rainfall';

describe('falling rain', () => {
  it('draws nothing while it is dry, and comes and goes gently', () => {
    const root = new THREE.Group();
    const rain = rainfall(root);
    const mesh = root.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    const light = new THREE.Color('#8899aa');
    const strength = (): number => mesh.material.uniforms['uRain']?.value as number;
    rain.update(1, 0, light);
    expect(mesh.visible).toBe(false);
    rain.update(1.02, 1, light);
    expect(strength()).toBeLessThan(0.1);
    for (let i = 0; i < 400; i++) rain.update(1 + i / 60, 1, light);
    expect(mesh.visible).toBe(true);
    expect(strength()).toBeGreaterThan(0.95);
    rain.dispose();
  });
});
