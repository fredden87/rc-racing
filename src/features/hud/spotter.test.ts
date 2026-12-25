import { describe, expect, it } from 'vitest';
import { beside } from './spotter';

const car = (x: number, z: number, yaw = 0) => ({ position: { x, z }, yaw });
const look = (me: ReturnType<typeof car>, ...others: ReturnType<typeof car>[]) => {
  const out = { left: 9, right: 9 };
  beside(me, others, out);
  return out;
};

describe('the spotter', () => {
  it('knows left from right, whichever way the car points', () => {
    // Body axes: forward is +z, left is +x.
    expect(look(car(0, 0), car(0.35, 0))).toEqual({ left: 1, right: 0 });
    expect(look(car(0, 0), car(-0.35, 0))).toEqual({ left: 0, right: 1 });
    // Heading for +x, left is -z.
    const turned = look(car(0, 0, Math.PI / 2), car(0, -0.5));
    expect(turned.left).toBeGreaterThan(0.7);
    expect(turned.right).toBe(0);
  });

  it('grows as they come closer, and names both sides at once', () => {
    const { left, right } = look(car(5, 5), car(5.9, 5), car(4.5, 4.8));
    expect(left).toBeGreaterThan(0.2);
    expect(right).toBeGreaterThan(left);
    expect(look(car(0, 0), car(0.4, -0.9)).left).toBeLessThan(look(car(0, 0), car(0.4, -0.3)).left);
  });

  it('is silent about cars in the picture, on the tail and far away', () => {
    expect(look(car(0, 0), car(0.4, 0.6), car(0.05, -0.6), car(2, 0), car(0.4, -2))).toEqual({ left: 0, right: 0 });
  });
});
