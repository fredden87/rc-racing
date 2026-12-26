import { defineEvent, defineService } from '@/shared';
import type { PowerType } from '@/features/powertrain';

export interface TrialRecord {
  readonly time: number;
  readonly carId: string;
  /** Who drove it, on a lap that came from somebody else and was sent with a name. */
  readonly driver?: string;
}
export interface TimeTrials {
  /** Best trial lap per track and power type. */
  record(trackId: string, power: PowerType): TrialRecord | null;
  /** The lap a friend sent for this track, if any. */
  friend(trackId: string, power: PowerType): TrialRecord | null;
  /** The player's best lap as the text of a file for a friend, with their name on it if they have given one. Null without a lap. */
  packLap(trackId: string, power: PowerType): string | null;
  /** Takes in a friend's lap. Throws an error with a message for the player if it is none. */
  openLap(text: string): { readonly trackId: string; readonly power: PowerType; readonly driver: string | null };
  /** The time of the ghost on the track: a mark of the lap board, a friend's lap or the player's best. Null without a ghost. */
  readonly chasing: number | null;
  /** Live gap to the ghost at the player's position, seconds, positive when slower. Null without a ghost. */
  readonly delta: number | null;
  /**
   * The lap in parts of equal length from the start line on: seconds lost to the ghost in each, negative for time gained, from the
   * latest time it was driven. Null where nothing is known, and as a whole without a ghost.
   */
  readonly splits: readonly (number | null)[] | null;
}
export const TimeTrialService = defineService<TimeTrials>('time-trial');
export const TrialRecordSet = defineEvent<{ trackId: string; power: PowerType; time: number; previous: number | null }>('time-trial.record');
