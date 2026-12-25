import { defineEvent, defineService } from '@/shared';
import type { Session } from '@/features/race';

export interface Podium {
  /** The race that has just ended put somebody at the controls on the podium. Screen 'podium' then shows it and goes on to 'results'. */
  readonly due: boolean;
}
export const PodiumService = defineService<Podium>('podium');
/** The first three are on their steps and the crowd may clap. `order` holds their indexes, winner first. */
export const PodiumOpened = defineEvent<{ session: Session; order: readonly number[] }>('podium.opened');
