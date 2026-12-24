import type { Slice } from '@/shared';
import { registerRace } from './view/system';

export * from './types';
export { createSession, RESET_SECONDS } from './session';
export type { PlayerControl } from './session';
export type { LayerFrame, RaceControl, SessionLayer, SessionLayerFactory } from './view/control';
export { PauseChanged, RaceControlService, SessionLayers, SessionStarted, SessionStopped } from './view/control';
export type { CarModels } from './view/world';
export { CarModelsService } from './view/world';

export const raceSlice: Slice = { id: 'race', register: registerRace };
