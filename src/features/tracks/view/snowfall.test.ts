import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { flakesAt, SHOWER_FLAKES, snowfall } from './snowfall';

describe('falling snow', () => {
  it('leaves noon clear and is thickest once the light goes', () => {
    const root = new THREE.Group();
    snowfall(root, flakesAt('noon'), '#ffffff').update(3);
    expect(root.children).toHaveLength(0);
    expect(flakesAt('morning')).toBeGreaterThan(0);
    expect(flakesAt('dusk')).toBeGreaterThan(flakesAt('morning') * 3);
  });

  it('starts gently when a shower comes, and nothing is drawn before', () => {
    const root = new THREE.Group();
    const life = snowfall(root, SHOWER_FLAKES, '#ffffff', 0);
    const points = root.children[0] as THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
    const falling = (): number => points.material.uniforms['uLast']?.value as number;
    life.update(0, 0);
    expect(points.visible).toBe(false);
    life.update(0.1, 1);
    expect(points.visible).toBe(true);
    expect(falling()).toBeLessThan(SHOWER_FLAKES * 0.05);
    for (let i = 0; i < 400; i++) life.update(0.1 + i / 60, 1);
    expect(falling()).toBeGreaterThan(SHOWER_FLAKES * 0.95);
  });

  it('falls at the pace of real flakes, big ones faster', () => {
    const root = new THREE.Group();
    const life = snowfall(root, flakesAt('dusk'), '#ffffff');
    const flakes = (root.children[0] as THREE.Points).geometry.getAttribute('aFlake');
    let [small, big, smalls, bigs] = [0, 0, 0, 0];
    for (let i = 0; i < flakes.count; i++) {
      const [size, speed] = [flakes.getX(i), flakes.getY(i)];
      expect(speed).toBeGreaterThan(0.5);
      expect(speed).toBeLessThan(1.5);
      if (size < 0.024) [small, smalls] = [small + speed, smalls + 1];
      else [big, bigs] = [big + speed, bigs + 1];
    }
    expect(big / bigs).toBeGreaterThan(small / smalls);
    life.dispose();
  });
});
