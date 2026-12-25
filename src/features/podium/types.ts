import { defineEvent, defineService } from '@/shared';
import type { Session } from '@/features/race';

export interface Podium {
  /** The race that has just ended put somebody at the controls on the podium. Screen 'podium' then shows it and goes on to 'results'. */
  readonly due: boolean;
  /**
   * The race that has just ended was the last of a series: when the player is among its first three, those stand on the
   * podium instead of the first three of the race. `standings` is best first.
   */
  celebrate(series: string, standings: readonly Placing[]): void;
}
/** Somebody's place in a series. */
export interface Placing {
  readonly name: string;
  readonly isPlayer: boolean;
  readonly points: number;
}
export const PodiumService = defineService<Podium>('podium');
/** The first three are on their steps and the crowd may clap. `order` holds their indexes, winner first, `series` the name of what they have won, null for a race. */
export const PodiumOpened = defineEvent<{ session: Session; order: readonly number[]; series: string | null }>('podium.opened');
