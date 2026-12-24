import { describe, expect, it } from 'vitest';
import { createMarshalRun } from './marshal-run';

const DT = 1 / 60;

describe('a turn marshal', () => {
  it('reaches the car before it is due back, sets it down and returns to the post', () => {
    for (const metres of [1.5, 6, 10]) {
      const m = createMarshalRun(3, -2);
      const seconds = 0.7 + metres / 5.5;
      m.call(seconds);
      const seen = new Set<string>();
      for (let t = 0; t < seconds - DT; t += DT) {
        m.update(DT, 3 + metres, -2);
        seen.add(m.pose);
      }
      // Close enough to lift it, too far to stand in it.
      const gap = Math.hypot(3 + metres - m.x, -2 - m.z);
      expect(gap).toBeGreaterThan(0.68);
      expect(gap).toBeLessThan(0.8);
      expect([...seen]).toEqual(['stand', 'run', 'kneel']);
      for (let t = 0; t < 1 + metres; t += DT) m.update(DT, 30, 30);
      expect(Math.hypot(m.x - 3, m.z + 2)).toBeLessThan(0.05);
      expect(m.pose).toBe('stand');
      expect(m.yaw).toBeNull();
    }
  });

  it('is back at the post at once when recalled', () => {
    const m = createMarshalRun(1, 1);
    m.call(2);
    for (let i = 0; i < 60; i++) m.update(DT, 6, 1);
    expect(m.x).toBeGreaterThan(1.5);
    m.recall();
    expect([m.x, m.z, m.yaw, m.pose]).toEqual([1, 1, null, 'stand']);
    m.update(DT, 6, 1);
    expect(m.x).toBe(1);
  });

  it('never moves faster than a person can sprint and stays put when nobody calls', () => {
    const m = createMarshalRun(0, 0);
    m.update(DT, 5, 5);
    expect([m.x, m.z, m.yaw]).toEqual([0, 0, null]);
    m.call(2);
    let x = 0;
    for (let i = 0; i < 120; i++) {
      m.update(DT, 40, 0);
      expect(m.x - x).toBeLessThanOrEqual(8 * DT + 1e-9);
      x = m.x;
    }
  });
});
