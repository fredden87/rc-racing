import type { Slice } from '@/shared';
import { registerAudio } from './view/system';

export { UiSound } from './events';
export { createEngineCore } from './engine-core';
export type { EngineCore, EngineParams } from './engine-core';
export {
  commutationFrequency,
  createEngineParams,
  engineFromState,
  firingFrequency,
  START_SECONDS,
  startSequence,
} from './engine-params';
export { ambiencePlan, attenuation, chooseVoices, dopplerRatio, MAX_OPPONENT_VOICES, panOf, sliderGain, TYRE_SOUNDS } from './mix';
export type { AmbiencePlan, TyreSound } from './mix';

export const audioSlice: Slice = { id: 'audio', register: registerAudio };
