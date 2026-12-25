import type { TimeOfDay } from '@/features/tracks';

/** In the order of the day. A track lists the time it looks best at first. */
export const TIMES: readonly TimeOfDay[] = ['morning', 'noon', 'dusk', 'night'];
export const TIME_NAMES: Record<TimeOfDay, string> = { morning: 'Morning', noon: 'Noon', dusk: 'Dusk', night: 'Night' };
