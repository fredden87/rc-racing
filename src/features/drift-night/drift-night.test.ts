import { describe, expect, it } from 'vitest';
import { DRIFTER } from '@/features/cars';
import { DRIFT_COURSE } from '@/features/tracks';
import { DRIFT_CARD, driftRun, placeOf, purseFor } from './card';
import { readBest } from './index';

describe('the card of a drift night', () => {
  it('stands in order, and puts whoever equals somebody behind them', () => {
    DRIFT_CARD.slice(1).forEach((l, i) => expect(DRIFT_CARD[i]?.points ?? 0).toBeGreaterThan(l.points));
    expect(placeOf(100)).toBe(1);
    expect(placeOf(DRIFT_CARD[0]?.points ?? 0)).toBe(2);
    expect(placeOf(0)).toBe(DRIFT_CARD.length + 1);
  });

  it('pays the first three', () => {
    expect([1, 2, 3, 4].map(purseFor)).toEqual([320, 220, 130, 0]);
  });

  it('lends the car, with the number of the player on it', () => {
    const run = driftRun('night', 42, 1);
    expect(run.trackId).toBe(DRIFT_COURSE.id);
    expect(run.entries).toHaveLength(1);
    expect(run.entries[0]).toMatchObject({ carId: DRIFTER.id, driver: 'player', look: { number: 42 } });
  });

  it('reads its save, and refuses what no judge would give', () => {
    expect(readBest({ best: 84 })).toBe(84);
    expect(readBest({ best: null })).toBeNull();
    expect(readBest(undefined)).toBeNull();
    for (const best of [-1, 101, 3.5, 'none']) expect(() => readBest({ best })).toThrow();
  });
});
