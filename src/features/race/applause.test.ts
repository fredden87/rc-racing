import { describe, expect, it } from 'vitest';
import { createApplause } from './applause';

const DT = 1 / 60;
const run = (seconds: number, crowd: ReturnType<typeof createApplause>, height: number, place: number | null): number => {
  let loudest = 0;
  for (let t = 0; t < seconds; t += DT) loudest = Math.max(loudest, crowd.update(DT, [0.08, height], place));
  return loudest;
};

describe('the crowd', () => {
  it('claps for a long flight once the car is down again, louder the longer it was', () => {
    const [short, long] = [0.55, 0.9].map((air) => {
      const crowd = createApplause(2);
      run(5, crowd, 0.08, null);
      expect(run(air, crowd, 0.5, null)).toBe(0);
      return run(0.1, crowd, 0.08, null);
    }) as [number, number];
    expect(short).toBeGreaterThan(0.2);
    expect(long).toBeGreaterThan(short);
  });

  it('does not get up for a hop or a place lost', () => {
    const crowd = createApplause(2);
    run(5, crowd, 0.08, 3);
    run(0.2, crowd, 0.5, 3);
    expect(run(1, crowd, 0.08, 3)).toBe(0);
    expect(run(1, crowd, 0.08, 4)).toBe(0);
  });

  it('likes a pass, a pass for the lead most, and needs its breath back in between', () => {
    const crowd = createApplause(2);
    run(5, crowd, 0.08, 4);
    expect(run(1, crowd, 0.08, 3)).toBeCloseTo(0.3);
    expect(run(1, crowd, 0.08, 2)).toBe(0);
    run(8, crowd, 0.08, 2);
    expect(run(1, crowd, 0.08, 1)).toBeCloseTo(0.6);
  });
});
