import { describe, expect, it } from 'vitest';
import type { Rally } from '@/features/rally';
import { RALLIES } from '@/features/rally';
import { stageVerdict } from './rally-screen';

const def = RALLIES[0];
if (!def) throw new Error('no rally');
/** The player's time and Rosa's, stage by stage. */
const after = (...stages: readonly (readonly [number, number])[]): Rally => ({
  def,
  seed: 1,
  driven: stages.map(([me, rosa]) => [{ name: 'You', isPlayer: true, time: me }, { name: 'Rosa', isPlayer: false, time: rosa }].sort((a, b) => a.time - b.time)),
});

describe('what is said after a stage', () => {
  it('tells the stage from the rally', () => {
    expect(stageVerdict(after([50, 52]))).toBe('Quickest, and you lead by 2.0 s');
    expect(stageVerdict(after([50, 52], [51, 50]))).toBe('Still in the lead, by 1.0 s');
    expect(stageVerdict(after([55, 50], [49, 50]))).toBe('Stage won. 4.0 s to Rosa');
    expect(stageVerdict(after([55, 50]))).toBe('2nd on the stage, 5.0 s to make up');
  });
  it('sums it up at the end', () => {
    expect(stageVerdict(after([50, 52], [50, 50.5], [50, 49]))).toBe('The rally is yours, by 1.5 s');
    expect(stageVerdict(after([50, 48], [50, 50], [50, 50]))).toBe('2nd, 2.0 s short of Rosa');
  });
});
