import type { Slice } from '@/shared';
import { registerReplay } from './view/system';

export type { Replay } from './types';
export type { ShotKind } from './shots';
export { createReplayCamera } from './view/cameras';
export { ReplayContact, ReplayService } from './types';

export const replaySlice: Slice = { id: 'replay', register: registerReplay };
