import type { Slice } from '@/shared';
import { registerHud } from './ui/register';

export type { TrackPlan } from './plan';
export { trackPlan } from './plan';
export { keyLabel } from './keys';

export const hudSlice: Slice = { id: 'hud', register: registerHud };
