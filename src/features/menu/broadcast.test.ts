import { describe, expect, it } from 'vitest';
import { buildTrack, trackById } from '@/features/tracks';
import type { OnAir } from './broadcast';
import { afterFlag, nextShot } from './broadcast';

const track = buildTrack(trackById('foxhole'));
const jump = track.jumps[0];
const car = (index: number, progress: number, over: Partial<OnAir> = {}): OnAir => ({ index, s: 0, progress, speed: 6, ...over });
/** Far from any take-off. */
const calm = ((jump?.landing ?? 0) + 3) % track.center.length;

describe('the race behind the menu', () => {
  it('opens on a car on the grid', () => {
    expect(nextShot(0, null, [car(2, 0, { speed: 0 }), car(1, 0, { speed: 0 })], track)).toMatchObject({ kind: 'orbit', car: 2 });
  });

  it('is at the jump when a car gets there, but not twice in a row', () => {
    const s = (jump?.takeoff ?? 0) - 7;
    const cars = [car(0, 50, { s: calm, speed: 0.5 }), car(1, 40, { s })];
    expect(nextShot(3, 'post', cars, track)).toMatchObject({ kind: 'flyby', car: 1 });
    expect(nextShot(3, 'flyby', cars, track).kind).not.toBe('flyby');
  });

  it('follows the closest fight and changes the angle every time', () => {
    const cars = [car(0, 90, { speed: 2 }), car(1, 70, { speed: 2 }), car(2, 69.2, { speed: 2 }), car(3, 40, { speed: 2 })];
    let previous: ReturnType<typeof nextShot>['kind'] | null = null;
    for (let n = 1; n < 20; n++) {
      const shot = nextShot(n, previous, cars, track);
      expect(shot.car).toBe(2);
      expect(shot.kind).not.toBe(previous);
      previous = shot.kind;
    }
  });
});

describe('past the flag', () => {
  const cars = [car(0, 90), car(1, 80), car(2, 70)];
  const shown = (since: number, home: number[]): number[] => afterFlag(since, 1, cars, (i) => home.includes(i)).map((c) => c.index);

  it('belongs to the player first, then to whoever still races, and in the end to everybody', () => {
    expect(shown(1, [1])).toEqual([1]);
    expect(shown(6, [1])).toEqual([0, 2]);
    expect(shown(9, [0, 1])).toEqual([2]);
    expect(shown(20, [0, 1, 2])).toEqual([0, 1, 2]);
  });
});
