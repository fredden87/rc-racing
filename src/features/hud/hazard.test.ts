import { describe, expect, it } from 'vitest';
import type { Obstacle } from './hazard';
import { hazardAhead } from './hazard';

const car = (s: number, over: Partial<Obstacle> = {}): Obstacle => ({ s, speed: 0, resetting: 0, finished: false, inLane: false, ...over });

describe('a car stopped ahead', () => {
  it('is called in time, across the start line too, and the nearest first', () => {
    expect(hazardAhead(100, 6, 150, [car(110)])).toBeCloseTo(10);
    expect(hazardAhead(145, 6, 150, [car(8), car(3)])).toBeCloseTo(8);
    expect(hazardAhead(100, 6, 150, [car(130)])).toBeNull();
  });
  it('is not one behind, moving, in the pits or home already', () => {
    expect(hazardAhead(100, 6, 150, [car(95), car(105, { speed: 4 }), car(105, { inLane: true }), car(105, { finished: true })])).toBeNull();
  });
  it('includes one a marshal is carrying, and is no news to a car standing still itself', () => {
    expect(hazardAhead(100, 6, 150, [car(105, { speed: 4, resetting: 1 })])).toBeCloseTo(5);
    expect(hazardAhead(100, 0.2, 150, [car(105)])).toBeNull();
  });
});
