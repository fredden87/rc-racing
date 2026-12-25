import { describe, expect, it } from 'vitest';
import type { LapLog } from '@/features/race';
import { lapChart, readLaps, turningPoint } from './laps';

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

describe('the lap chart', () => {
  const car = (index: number, ...times: number[]) => ({ index, lapLog: clean(...times) });

  it('starts on the grid and follows who crossed the line first on every lap', () => {
    // The last on the grid takes both in the second lap; the sheet comes in finishing order.
    const chart = lapChart([car(2, 22, 18), car(0, 20, 21), car(1, 21, 21)]);
    expect(chart).toEqual([
      { index: 0, places: [1, 1, 2] },
      { index: 1, places: [2, 2, 3] },
      { index: 2, places: [3, 3, 1] },
    ]);
  });

  it('ends the line of a car with its last lap', () => {
    const chart = lapChart([car(0, 20, 20, 20), car(1, 30, 31), car(2)]);
    expect(chart.map((l) => l.places)).toEqual([[1, 1, 1, 1], [2, 2, 2], [3]]);
  });

  it('names the lap that turned the race', () => {
    expect(turningPoint([6, 4, 3, 5, 5])).toEqual({ lap: 1, gained: 2 });
    expect(turningPoint([3, 2, 5, 4])).toEqual({ lap: 2, gained: -3 });
    expect(turningPoint([3, 2, 1, 2])).toBeNull();
  });
});
