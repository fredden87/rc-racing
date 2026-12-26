import { describe, expect, it } from 'vitest';
import { createEventBus, FIXED_DT } from '@/shared';
import type { Session } from '@/features/race';
import { createSession, DUTY_PATIENCE, HelpWanted } from '@/features/race';
import { trackById, TRACKS } from '@/features/tracks';
import type { Duty } from './duty';
import { createDuty, FAULT, tallyOf } from './duty';
import { beginnersHeat, HEAT_SECONDS } from './heat';
import { createDutyBook } from './report';

const spot = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
const near = { s: 0, offset: 0, distance: 0 };

/** Where somebody goes who runs to the nearest car, takes it back, and then gets off the track. */
const where = (s: Session, d: Duty): readonly [number, number] => {
  if (d.holding !== null) {
    s.spotOf(d.holding, spot);
    return [spot.x - d.x, spot.z - d.z];
  }
  const [car] = s.competitors
    .filter((c) => c.resetting === Infinity)
    .map((c) => [c.car.position.x - d.x, c.car.position.z - d.z] as const)
    .sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  if (car) return car;
  s.track.center.project(d.x, d.z, near);
  s.track.center.at(near.s, spot);
  const side = Math.sign(near.offset || 1);
  return Math.abs(near.offset) < spot.half + 0.6 ? [spot.tz * side, -spot.tx * side] : [0, 0];
};

const shift = (trackId: string, seed: number, works: boolean) => {
  const bus = createEventBus();
  const s = createSession(beginnersHeat(trackById(trackId), 'noon', 'dry', seed), bus, null);
  const d = createDuty(s, bus);
  let calls = 0;
  bus.on(HelpWanted, () => calls++);
  while (s.phase !== 'finished' && s.time < HEAT_SECONDS + 60) {
    const [x, z] = works ? where(s, d) : [0, 0];
    s.step(FIXED_DT);
    d.step(FIXED_DT, x, z);
  }
  const tally = tallyOf(d.notes);
  // The flag is out: whatever still happens is not in the books.
  for (let i = 0; i < 12 / FIXED_DT; i++) {
    const [x, z] = works ? where(s, d) : [0, 0];
    s.step(FIXED_DT);
    d.step(FIXED_DT, x, z);
  }
  expect(tallyOf(d.notes)).toEqual(tally);
  return { s, d, calls, tally };
};

describe('marshal duty', () => {
  it.each(['foxhole', 'quayside'])('gives a marshal who runs enough to do at %s, and thanks them for it', (id) => {
    const shifts = [3, 9, 21].map((seed) => shift(id, seed, true));
    const back = shifts.reduce((n, r) => n + r.tally.back, 0);
    expect(back).toBeGreaterThanOrEqual(36);
    for (const { tally, calls } of shifts) {
      expect(tally.back + tally.late).toBeLessThanOrEqual(calls);
      expect(tally.late).toBeLessThanOrEqual(calls / 5);
    }
    const waits = shifts.flatMap((r) => (r.tally.mean === null ? [] : [r.tally.mean]));
    expect(Math.max(...waits)).toBeLessThan(7);
    expect(shifts.reduce((n, r) => n + r.tally.points, 0)).toBeGreaterThan(back * 5);
  });

  it('leaves the cars to the posts when nobody comes, and the race goes on', () => {
    const { s, calls, tally } = shift('foxhole', 3, false);
    expect(calls).toBeGreaterThan(3);
    expect(tally).toMatchObject({ back: 0, points: 0, mean: null });
    expect(tally.late).toBeGreaterThanOrEqual(calls - s.competitors.length);
    expect(s.phase).toBe('finished');
  });

  it('holds a car out of the race until it is set down where it left the track', () => {
    const bus = createEventBus();
    const s = createSession(beginnersHeat(trackById('foxhole'), 'noon', 'dry', 3), bus, null);
    const go = (seconds: number): void => {
      for (let i = 0; i < seconds / FIXED_DT; i++) s.step(FIXED_DT);
    };
    go(10);
    // One that is still on its way: beginners get into trouble early.
    const c = s.competitors.find((o) => o.resetting === 0 && o.car.speed > 1);
    if (!c) throw new Error('nobody races');
    const { index } = c;
    expect(s.lift(index)).toBe(false);
    s.requestReset(index);
    go(DUTY_PATIENCE - 2);
    expect(c.resetting).toBe(Infinity);
    expect(s.lift(index)).toBe(true);
    expect(s.lift(index)).toBe(false);
    s.spotOf(index, spot);
    const before = { ...spot };
    s.carry(index, 0, 0, 0);
    go(5);
    // In somebody's hands no post comes for it any more.
    expect(c.carried).toBe(true);
    expect(c.car.position.x).toBeCloseTo(0);
    s.setDown(index);
    expect(c.resetting).toBe(0);
    expect(Math.hypot(c.car.position.x - before.x, c.car.position.z - before.z)).toBeLessThan(2.5);
    // It drives on, however short: these are beginners.
    let fastest = 0;
    for (let i = 0; i < 30; i++) {
      go(0.1);
      fastest = Math.max(fastest, c.car.speed);
    }
    expect(fastest).toBeGreaterThan(1.5);
  });

  it('keeps the marshal inside the fence on every track', () => {
    for (const def of TRACKS) {
      const bus = createEventBus();
      const s = createSession(beginnersHeat(def, 'noon', 'dry', 3), bus, null);
      const d = createDuty(s, bus);
      const { venue } = s.track;
      for (const [x, z] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) for (let i = 0; i < 12 / FIXED_DT; i++) d.step(FIXED_DT, x, z);
      expect(d.x).toBeGreaterThan(venue.x0);
      expect(d.x).toBeLessThan(venue.x1);
      expect(d.z).toBeGreaterThan(venue.z0);
      expect(d.z).toBeLessThan(venue.z1);
    }
  });

  it('counts points per car, takes them off for faults and never goes below nothing', () => {
    const quick = { kind: 'back', index: 1, seconds: 4, points: 15, word: 'Quick' } as const;
    const boots = { kind: 'boots', index: 2 } as const;
    expect(tallyOf([quick, { ...quick, seconds: 6, points: 10 }, boots])).toMatchObject({ back: 2, faults: 1, mean: 5, quickest: 4, points: 25 - FAULT });
    expect(tallyOf([boots, boots]).points).toBe(0);
  });

  it('remembers the best shift, and refuses a broken save', () => {
    const book = createDutyBook();
    const tally = tallyOf([{ kind: 'back', index: 0, seconds: 4, points: 15, word: 'Quick' }]);
    expect(book.book(tally)).toBe(true);
    expect(book.book(tally)).toBe(false);
    const other = createDutyBook();
    other.load(book.dump());
    expect([other.best, other.cars]).toEqual([15, 2]);
    expect(() => other.load({ best: -1, cars: 0 })).toThrow();
    expect(other.best).toBe(15);
  });
});
