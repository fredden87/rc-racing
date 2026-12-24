import type { Track } from '@/features/tracks';
import type { VehicleBody } from '@/features/vehicle-dynamics';
import { planJumps } from './jumps';
import type { SpeedProfile } from './profile';
import { createSpeedProfile } from './profile';
import { STYLES } from './tuning';

/** The speed a decent club driver carries at every point of the lap in this car, braking zones included. */
export const clubPace = (track: Track, car: VehicleBody): Pick<SpeedProfile, 'at'> => {
  const style = STYLES.medium;
  return createSpeedProfile(track, car, style, 0.5, planJumps(track, style.overshoot));
};
