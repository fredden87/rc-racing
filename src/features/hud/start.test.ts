import { describe, expect, it } from 'vitest';
import type { SessionConfig } from '@/features/race';
import { startNote } from './start';

const config = (over: Partial<SessionConfig>): SessionConfig => ({
  mode: 'quick',
  trackId: 'foxhole',
  time: 'noon',
  limit: { kind: 'time', seconds: 120 },
  start: 'grid',
  difficulty: 'medium',
  seed: 1,
  assists: { steering: 0.5, stability: 0.5 },
  entries: [],
  ...over,
});

describe('the note before the start', () => {
  it('names the price of a jump start until it is paid', () => {
    expect(startNote(config({}), 0, 0)).toMatch(/wait for the tone.*10 s/i);
    expect(startNote(config({}), 1, 10)).toBe('');
  });

  it('tells newcomers only why their car does not move', () => {
    expect(startNote(config({ difficulty: 'easy' }), 0, 0)).toBe('');
    expect(startNote(config({ difficulty: 'easy' }), 1, 0)).toMatch(/held/i);
  });

  it('keeps quiet in a heat, where cars are called one by one', () => {
    expect(startNote(config({ start: 'staggered' }), 1, 0)).toBe('');
  });
});
