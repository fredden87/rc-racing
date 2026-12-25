import { describe, expect, it } from 'vitest';
import { laySward } from './sward';

describe('the lawn', () => {
  const size = 512;
  const { height, shade } = laySward(size);

  it('covers the ground with blades at every height, so that wear can lay the soil bare', () => {
    const share = (test: (h: number) => boolean): number => height.filter(test).length / height.length;
    expect(share((h) => h > 0)).toBeGreaterThan(0.95);
    expect(share((h) => h < 0.45)).toBeGreaterThan(0.05);
    expect(share((h) => h > 0.8)).toBeGreaterThan(0.2);
    expect(shade.every((v) => v >= 0 && v <= 1)).toBe(true);
  });

  it('is the same lawn every time and repeats without a seam', () => {
    expect(laySward(size).height).toEqual(height);
    /** Mean step from one row to another. */
    const step = (a: number, b: number): number => {
      let sum = 0;
      for (let x = 0; x < size; x++) sum += Math.abs((height[a * size + x] ?? 0) - (height[b * size + x] ?? 0));
      return sum / size;
    };
    const inside = [40, 90, 140, 190].reduce((sum, y) => sum + step(y, y + 1), 0) / 4;
    expect(step(size - 1, 0)).toBeLessThan(inside * 1.4);
  });
});
