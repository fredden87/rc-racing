import { defineEvent, defineService } from '@/shared';
import type { PowerType } from '@/features/powertrain';

export interface TrialRecord {
  readonly time: number;
  readonly carId: string;
}
export interface TimeTrials {
  /** Best trial lap per track and power type. */
  record(trackId: string, power: PowerType): TrialRecord | null;
  /** The time of the ghost on the track: a mark of the lap board or the player's best. Null without a ghost. */
  readonly chasing: number | null;
  /** Live gap to the ghost at the player's position, seconds, positive when slower. Null without a ghost. */
  readonly delta: number | null;
}
export const TimeTrialService = defineService<TimeTrials>('time-trial');
export const TrialRecordSet = defineEvent<{ trackId: string; power: PowerType; time: number; previous: number | null }>('time-trial.record');
