import { describe, expect, it } from 'vitest';
import type { Lane } from '@/features/race';
import { passStory } from './drag-screen';

const lane = (over: Partial<Lane>): Lane => ({ green: 0, ideal: 3, reaction: 0.1, early: 0.4, elapsed: 3, speed: 15, foul: null, ...over }) as Lane;

describe('what the slip says about a pass', () => {
  it('names what decided it: the thumb or the car', () => {
    expect(passStory(lane({ reaction: 0.05 }), lane({ reaction: 0.2 }), true)).toMatch(/^Won at the light, by 0\.150/);
    expect(passStory(lane({ elapsed: 2.9 }), lane({}), true)).toMatch(/^Won on the way, by 0\.100/);
    expect(passStory(lane({ reaction: 0.3 }), lane({}), false)).toMatch(/^Lost at the light, by 0\.200/);
    expect(passStory(lane({ elapsed: 3.2 }), lane({}), false)).toMatch(/^Lost on the way, by 0\.200/);
  });
  it('counts the head start in the margin', () => {
    // The slower car leaves 0.7 s sooner and needs 0.7 s more: only the thumbs differ.
    expect(passStory(lane({ elapsed: 3.2, reaction: 0.05 }), lane({ green: 0.7, elapsed: 2.5 }), true)).toMatch(/by 0\.050/);
  });
  it('puts a foul before everything else', () => {
    expect(passStory(lane({ foul: 'red', reaction: -0.03 }), lane({}), false)).toBe('Red light: you left 0.030 s too soon');
    expect(passStory(lane({}), lane({ foul: 'lane' }), true)).toMatch(/crossed the paint/);
  });
});
