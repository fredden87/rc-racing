import { describe, expect, it } from 'vitest';
import type { LapLog } from '@/features/race';
import { readLaps } from './laps';

const clean = (...times: number[]): LapLog[] => times.map((time) => ({ time, note: 'clean' }));

describe('the lap sheet', () => {
  it('leaves the first lap, stops and marshals out of the average', () => {
    const r = readLaps([...clean(24, 20, 21), { time: 31, note: 'stop' }, ...clean(19), { time: 26, note: 'marshal' }]);
    expect(r.average).toBeCloseTo(20);
    expect(r.consistency).toBeCloseTo(100 * (1 - Math.sqrt(2 / 3) / 20));
  });

  it('names the lap that cost the most and why', () => {
    expect(readLaps([...clean(24, 20, 20), { time: 26, note: 'marshal' }, ...clean(20)]).worst).toEqual({ lap: 4, loss: 6, note: 'marshal' });
    expect(readLaps(clean(24, 20, 20.1, 20.2)).worst).toBeNull();
  });

  it('is perfect for equal laps, lower for a scrappy run, and silent on too few', () => {
    expect(readLaps(clean(23, 20, 20, 20)).consistency).toBe(100);
    expect(readLaps(clean(23, 20, 24, 20)).consistency).toBeLessThan(92);
    expect(readLaps(clean(23, 20, 20)).consistency).toBeNull();
    expect(readLaps(clean(23)).average).toBeNull();
    expect(readLaps([]).average).toBeNull();
  });
});
