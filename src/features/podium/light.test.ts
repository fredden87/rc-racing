import { describe, expect, it } from 'vitest';
import { lampOn, sunOn } from './light';

const yaws = Array.from({ length: 24 }, (_, i) => (i / 24) * Math.PI * 2);
const suns = [0, 1, 2, 3, 4, 5].flatMap((a) => [0.15, 0.4, 0.9].map((y) => ({ x: Math.sin(a) * Math.sqrt(1 - y * y), y, z: Math.cos(a) * Math.sqrt(1 - y * y) })));
/** How squarely it shines on somebody who looks along `yaw`. */
const onFaces = (l: { x: number; z: number }, yaw: number): number => l.x * Math.sin(yaw) + l.z * Math.cos(yaw);

describe('the light on the podium', () => {
  it('always falls on the faces, from above', () => {
    for (const yaw of yaws) {
      for (const sun of suns) {
        const l = sunOn(sun, yaw);
        expect(Math.hypot(l.x, l.y, l.z)).toBeCloseTo(1);
        expect(l.y).toBeGreaterThan(0);
        expect(onFaces(l, yaw)).toBeGreaterThan(0.5);
      }
      expect(onFaces(lampOn(yaw), yaw)).toBeGreaterThan(0.5);
    }
  });

  it('stays the sun of the day when that is in front already', () => {
    const l = sunOn({ x: 0.3, y: 0.5, z: Math.sqrt(1 - 0.34) }, 0.2);
    expect(l.x).toBeCloseTo(0.3);
    expect(l.y).toBeCloseTo(0.5);
    expect(l.z).toBeCloseTo(Math.sqrt(1 - 0.34));
  });
});
