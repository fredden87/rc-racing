import { describe, expect, it } from 'vitest';
import { buildTrack, TRACKS } from '@/features/tracks';
import { trackPlan } from './index';
import { createEnergyBook, createGapBook, formatClock, needsStop } from './timing';

describe('hud timing', () => {
  it('measures gaps at the same gate and counts laps down', () => {
    const book = createGapBook(4);
    for (let i = 0; i < 9; i++) book.pass(0, i * 5);
    for (let i = 0; i < 3; i++) book.pass(1, i * 5 + 1.5);
    expect(book.gap(1, 0)).toEqual({ laps: 1, seconds: 1.5 });
    expect(book.gap(0, 0)).toEqual({ laps: 0, seconds: 0 });
    expect(book.gap(2, 0)).toBeNull();
  });

  it('estimates laps left from the laps already driven', () => {
    const book = createEnergyBook();
    book.lineCrossed(1);
    expect(book.lapsLeft(1)).toBeNull();
    book.lineCrossed(0.9);
    book.lineCrossed(0.8);
    expect(book.lapsLeft(0.8)).toBeCloseTo(8);
    book.serviced();
    book.lineCrossed(1);
    expect(book.lapsLeft(1)).toBeCloseTo(10);
  });

  it('calls the car in only when it would not make the finish', () => {
    expect(needsStop(0.5, 5, 20)).toBe(false);
    expect(needsStop(0.15, 1.5, 6)).toBe(true);
    expect(needsStop(0.15, 1.5, 1)).toBe(false);
    expect(needsStop(0.1, null, null)).toBe(true);
  });

  it('formats a race clock', () => {
    expect(formatClock(125.9)).toBe('2:05');
    expect(formatClock(-1)).toBe('0:00');
  });

  it('draws every track as the drivers see it, stand towards the bottom', () => {
    for (const def of TRACKS) {
      const plan = trackPlan(buildTrack(def));
      expect(plan.line.startsWith('M')).toBe(true);
      expect(plan.line.includes('NaN') || plan.pit.includes('NaN')).toBe(false);
      const ys = plan.line.slice(1, -1).split('L').map((point) => Number(point.split(' ')[1]));
      expect(plan.stand.y).toBeGreaterThanOrEqual(ys.reduce((a, b) => a + b, 0) / ys.length - 0.1);
    }
  });
});
