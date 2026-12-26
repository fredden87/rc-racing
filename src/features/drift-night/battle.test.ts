import { describe, expect, it } from 'vitest';
import { battleRun, leadsNext, openBattle, outcome, RIVALS, totals, withRun } from './battle';
import { readBeaten } from './index';

const fresh = openBattle(2, 'night', 9, true);

describe('a twin battle', () => {
  it('is two runs with the places swapped', () => {
    const first = battleRun(fresh, 7);
    expect(first?.entries.map((e) => e.name)).toEqual(['You', RIVALS[2]?.name]);
    const half = withRun(fresh, 70, 60);
    expect(outcome(half)).toBeNull();
    expect(leadsNext(half)).toBe(false);
    expect(battleRun(half, 7)?.entries.map((e) => e.name)).toEqual([RIVALS[2]?.name, 'You']);
    const done = withRun(half, 50, 55);
    expect(totals(done)).toEqual({ mine: 120, theirs: 115 });
    expect(outcome(done)).toBe('won');
    expect(battleRun(done, 7)).toBeNull();
    expect(done.runs.map((r) => r.leads)).toEqual([true, false]);
  });

  it('goes on for two more runs when it is level', () => {
    const level = withRun(withRun(fresh, 60, 50), 50, 60);
    expect(outcome(level)).toBeNull();
    expect(battleRun(level, 7)?.entries[0]?.name).toBe('You');
    const third = withRun(level, 80, 20);
    // One run up is not enough: the other has yet to lead.
    expect(outcome(third)).toBeNull();
    expect(outcome(withRun(third, 0, 70))).toBe('lost');
  });

  it('never sends out two cars with one number', () => {
    for (const [i, r] of RIVALS.entries()) {
      const numbers = battleRun(openBattle(i, 'dusk', 1, false), r.look.number)?.entries.map((e) => e.look.number) ?? [];
      expect(new Set(numbers).size).toBe(2);
    }
  });

  it('puts a friend in the second seat, in other colours, with the places swapped as well', () => {
    const friends = openBattle('friend', 'dusk', 3, false);
    const first = battleRun(friends, 2);
    expect(first?.entries.map((e) => [e.name, e.driver])).toEqual([['Player 2', 'guest'], ['Player 1', 'player']]);
    expect(first?.entries.map((e) => e.look.custom !== null)).toEqual([true, false]);
    expect(new Set(first?.entries.map((e) => e.look.number)).size).toBe(2);
    expect(battleRun(withRun(friends, 50, 60), 2)?.entries[0]?.name).toBe('Player 1');
  });

  it('meets better drivers for more money', () => {
    RIVALS.slice(1).forEach((r, i) => {
      expect(r.skill).toBeGreaterThan(RIVALS[i]?.skill ?? 1);
      expect(r.purse).toBeGreaterThan(RIVALS[i]?.purse ?? 0);
    });
  });

  it('reads how many are beaten, from saves of before the battles too', () => {
    expect(readBeaten({ best: 80 })).toBe(0);
    expect(readBeaten({ best: 80, beaten: 3 })).toBe(3);
    for (const beaten of [-1, 6, 1.5, 'all']) expect(() => readBeaten({ beaten })).toThrow();
  });
});
