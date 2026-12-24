import { describe, expect, it } from 'vitest';
import { CARS, defaultSetup } from '@/features/cars';
import { carStats, STAT_ROWS } from './stats';

describe.each(CARS)('$name stats', (spec) => {
  const electric = carStats(spec, 'electric', defaultSetup(spec));
  const nitro = carStats(spec, 'nitro', defaultSetup(spec));

  it('are plausible for both power types', () => {
    for (const s of [electric, nitro]) {
      expect(s.topSpeed).toBeGreaterThan(10);
      expect(s.topSpeed).toBeLessThan(30);
      expect(s.sprint).toBeGreaterThan(0.3);
      expect(s.sprint).toBeLessThan(2.5);
      expect(s.grip).toBeGreaterThan(0.6);
      expect(s.grip).toBeLessThan(2);
      for (const row of STAT_ROWS) {
        expect(row.bar(s)).toBeGreaterThan(0);
        expect(row.bar(s)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('tell nitro from electric', () => {
    expect(nitro.weight).toBeGreaterThan(electric.weight);
    expect(nitro.topSpeed).not.toBeCloseTo(electric.topSpeed, 1);
    expect(nitro.sprint).not.toBeCloseTo(electric.sprint, 3);
  });

  it('show what gearing does', () => {
    const tall = carStats(spec, 'electric', { ...defaultSetup(spec), gearing: 1 });
    const short = carStats(spec, 'electric', { ...defaultSetup(spec), gearing: -1 });
    expect(tall.topSpeed).toBeGreaterThan(short.topSpeed);
  });
});
