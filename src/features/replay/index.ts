import type { Slice } from '@/shared';
import { registerReplay } from './view/system';

export type { CameraChoice, Replay, ReplayDeck } from './types';
export { ReplayContact, ReplayService } from './types';
export { createCarSample, createRecorder, REPLAY_HZ, REPLAY_SECONDS } from './recorder';
export type { CarSample, Recorder, ReplayEvent, WheelSample } from './recorder';
export { findMoments } from './moments';
export type { Moment, MomentKind } from './moments';
export { planShots, rateAt, shotAt } from './shots';
export type { Cut, Shot, ShotKind, SlowSegment } from './shots';

export const replaySlice: Slice = { id: 'replay', register: registerReplay };
