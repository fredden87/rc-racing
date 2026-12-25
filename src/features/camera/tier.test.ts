import { describe, expect, it } from 'vitest';
import { createTierJudge } from './tier';

const race = (judge: ReturnType<typeof createTierJudge>, fps: number, seconds = 30): string => {
  for (let i = 0; i < fps * seconds; i++) judge.frame(1 / fps);
  return judge.settle();
};

describe('the quality a computer gets', () => {
  it('climbs where there is room', () => {
    const judge = createTierJudge();
    expect(judge.tier).toBe('medium');
    expect(race(judge, 60)).toBe('high');
    expect(race(judge, 60)).toBe('high');
  });

  it('comes back from what proved too much, and does not try it again', () => {
    const judge = createTierJudge();
    race(judge, 60);
    expect(race(judge, 38)).toBe('medium');
    for (let i = 0; i < 5; i++) expect(race(judge, 60)).toBe('medium');
    judge.reset();
    expect(race(judge, 60)).toBe('high');
  });

  it('gives up the look only where the game is hard to play', () => {
    expect(race(createTierJudge(), 30)).toBe('medium');
    const slow = createTierJudge();
    expect(race(slow, 15, 60)).toBe('low');
    expect(race(slow, 60)).toBe('low');
  });

  it('does not judge a short look or hiccups', () => {
    const judge = createTierJudge();
    expect(race(judge, 60, 4)).toBe('medium');
    for (let i = 0; i < 1000; i++) judge.frame(i % 5 ? 1 / 60 : 0.6);
    expect(judge.settle()).toBe('high');
  });

  it('remembers between visits and survives bad data', () => {
    const judge = createTierJudge();
    race(judge, 60);
    race(judge, 30);
    const next = createTierJudge();
    next.load(JSON.parse(JSON.stringify(judge.dump())));
    expect(race(next, 60)).toBe('medium');
    for (const bad of [null, 3, { tier: 'ultra', failed: 7 }]) {
      next.load(bad);
      expect(next.tier).toBe('medium');
    }
    expect(race(next, 60)).toBe('high');
  });
});
