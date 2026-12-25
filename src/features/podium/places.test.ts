import { describe, expect, it } from 'vitest';
import type { SessionConfig } from '@/features/race';
import { earnsCeremony, faceOf, podiumRows } from './places';

const race: Pick<SessionConfig, 'start' | 'limit'> = { start: 'grid', limit: { kind: 'laps', laps: 5 } };
/** Cars by their index, in the order they finished. */
const finish = (...order: number[]): { index: number; place: number; laps: number }[] => order.map((index, i) => ({ index, place: i + 1, laps: 5 }));

describe('the podium', () => {
  it('takes the first three of a race, winner first', () => {
    expect(podiumRows(race, finish(4, 0, 2, 1, 3).reverse()).map((r) => r.index)).toEqual([4, 0, 2]);
    expect(podiumRows(race, finish(1, 0)).map((r) => r.index)).toEqual([1, 0]);
  });

  it('is not for heats, practice or a car alone, nor for one that never got round', () => {
    expect(podiumRows({ ...race, start: 'staggered' }, finish(0, 1, 2))).toEqual([]);
    expect(podiumRows({ ...race, limit: { kind: 'open' } }, finish(0, 1, 2))).toEqual([]);
    expect(podiumRows(race, finish(0))).toEqual([]);
    expect(podiumRows(race, finish(0, 1, 2).map((r) => ({ ...r, laps: r.index === 2 ? 0 : 5 })))).toHaveLength(2);
  });

  it('is shown when a driver at the controls has earned it', () => {
    expect(earnsCeremony(race, finish(0, 1, 2, 3), [0])).toBe(true);
    expect(earnsCeremony(race, finish(1, 2, 3, 0), [0])).toBe(false);
    // The second driver counts as well.
    expect(earnsCeremony(race, finish(1, 2, 3, 0), [0, 3])).toBe(true);
    // Last is last, also in a field of two.
    expect(earnsCeremony(race, finish(1, 0), [0])).toBe(false);
    expect(earnsCeremony(race, finish(0, 1, 2), [])).toBe(false);
  });

  it('knows people by their names', () => {
    expect(faceOf('You')).toBe(faceOf('You'));
    expect(faceOf('You')).not.toBe(faceOf('Yuo'));
  });
});
