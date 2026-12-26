import { expect, it } from 'vitest';
import { openBattle, withRun } from '@/features/drift-night';
import { battleStory } from './battle-screen';

it('tells where a battle stands', () => {
  const fresh = openBattle(0, 'night', 1, false);
  expect(battleStory(withRun(fresh, 61, 60))).toBe('1 point up. Now you lead');
  expect(battleStory(withRun(fresh, 40, 60))).toBe('20 points down. Now you lead');
  expect(battleStory(withRun(fresh, 60, 60))).toBe('Level. Now you lead');
  expect(battleStory(withRun(withRun(fresh, 60, 50), 50, 60))).toBe('All level. One more time');
  expect(battleStory(withRun(withRun(fresh, 60, 50), 60, 50))).toBe('You beat Gus by 20 points');
  expect(battleStory(withRun(withRun(fresh, 10, 50), 60, 50))).toBe('Gus wins by 30 points');
});

it('calls two friends by their names', () => {
  const fresh = openBattle('friend', 'night', 1, true);
  expect(battleStory(withRun(fresh, 61, 60))).toBe('Player 1 is 1 point up');
  expect(battleStory(withRun(fresh, 40, 60))).toBe('Player 2 is 20 points up');
  expect(battleStory(withRun(withRun(fresh, 60, 50), 60, 50))).toBe('Player 1 wins by 20 points');
  expect(battleStory(withRun(withRun(fresh, 10, 50), 60, 50))).toBe('Player 2 wins by 30 points');
});
