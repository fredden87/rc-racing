import type { Slice } from '@/shared';
import { registerReplay } from './view/system';

export type { Replay } from './types';
export { ReplayContact, ReplayService } from './types';

export const replaySlice: Slice = { id: 'replay', register: registerReplay };
