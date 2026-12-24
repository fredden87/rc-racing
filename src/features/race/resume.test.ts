import { describe, expect, it } from 'vitest';
import { createEventBus, FIXED_DT } from '@/shared';
import { carById, defaultSetup } from '@/features/cars';
import type { Session } from './index';
import { createSession } from './index';
import { createResumeCount, needsCount } from './resume';

const practice = (): Session => {
  const spec = carById('skitter');
  const s = createSession(
    {
      mode: 'practice', trackId: 'foxhole', time: 'noon', limit: { kind: 'open' }, start: 'grid', difficulty: 'easy', seed: 1,
      assists: { steering: 0.5, stability: 0.5 },
      entries: [{ name: 'You', driver: 'player', carId: spec.id, power: 'electric', setup: defaultSetup(spec), look: { livery: 'tangerine', custom: null, number: 7 }, skill: 0 }],
    },
    createEventBus(),
    (car) => {
      car.input.throttle = s.time > 1 ? 1 : 0;
    },
  );
  return s;
};

describe('coming back from a pause', () => {
  it('counts for a car on the move, and not for one at rest', () => {
    const s = practice();
    for (let i = 0; i < 9 / FIXED_DT && !(s.phase === 'racing' && s.time > 0.5); i++) s.step(FIXED_DT);
    expect(needsCount(s)).toBe(false);
    for (let i = 0; i < 1.2 / FIXED_DT; i++) s.step(FIXED_DT);
    expect(needsCount(s)).toBe(true);
  });

  it('counts three, two, one at any frame rate and then lets go once', () => {
    for (const dt of [1 / 144, 1 / 60, 0.1]) {
      const heard: number[] = [];
      const count = createResumeCount((n) => heard.push(n));
      count.start();
      let time = 0;
      let done = 0;
      for (let i = 0; i < 3 / dt; i++) {
        if (count.running) time += dt;
        if (count.step(dt)) done++;
      }
      expect(heard).toEqual([3, 2, 1]);
      expect(done).toBe(1);
      expect(time).toBeGreaterThan(1.6);
      expect(time).toBeLessThan(1.8);
    }
  });

  it('stops counting when the player pauses again', () => {
    const count = createResumeCount(() => undefined);
    count.start();
    count.step(0.3);
    count.cancel();
    expect(count.running).toBe(false);
    expect(count.step(5)).toBe(false);
  });
});
