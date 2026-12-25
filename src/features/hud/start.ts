import type { SessionConfig } from '@/features/race';
import { heldToTone, JUMP_START_PENALTY } from '@/features/race';

/** What the board says while the field waits for the tone. */
export const startNote = (config: SessionConfig, throttle: number, penalty: number): string => {
  if (config.start !== 'grid' || penalty > 0) return '';
  if (heldToTone(config)) return throttle > 0.1 ? (config.headStarts ? 'Held on the grid until your number is called' : 'Held on the grid until the tone') : '';
  return `Wait for the tone: a jump start costs ${JUMP_START_PENALTY} s`;
};
