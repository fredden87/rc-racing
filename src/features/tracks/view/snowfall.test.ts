import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { flakesAt, snowfall } from './snowfall';

describe('falling snow', () => {
  it('leaves noon clear and is thickest once the light goes', () => {
    const root = new THREE.Group();
    snowfall(root, 'noon', '#ffffff').update(3);
    expect(root.children).toHaveLength(0);
    expect(flakesAt('morning')).toBeGreaterThan(0);
    expect(flakesAt('dusk')).toBeGreaterThan(flakesAt('morning') * 3);
  });

  it('falls at the pace of real flakes, big ones faster', () => {
    const root = new THREE.Group();
    const life = snowfall(root, 'dusk', '#ffffff');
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
