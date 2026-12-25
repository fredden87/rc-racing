import type { Slice } from '@/shared';
import { registerPodium } from './view/system';

export { PodiumOpened, PodiumService } from './types';

export const podiumSlice: Slice = { id: 'podium', register: registerPodium };
