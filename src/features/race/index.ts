import type { Slice } from '@/shared';
import { registerRace } from './view/system';

export * from './types';
export { DRIFT_POINTS, DRIFTING } from './drift-judge';
export { driverName, friendName, isNamed, LONGEST_NAME, ownName, signedBy } from './driver-name';
export { REPAIR_SECONDS } from './breakages';
export { covers, CRAWL_POINTS, createCrawlSession } from './crawl';
export { createDragSession, idealPass, LANE_LIGHTS } from './drag';
export { createSession, DUTY_PATIENCE, heldToTone, JUMP_START_PENALTY, SETTLED } from './session';
export { bestChassis, bestTire, createField, DRIVERS, freshTire, gridFromResults, HABITS, localAt, suits } from './field';
export { fieldPace, headStartsFor, withHandicap } from './handicap';
export type { Roster } from './field';
export type { TeamStanding } from './teams';
export { TEAM_POINTS, teamOf, teamsAfter, teamTable, teamUp } from './teams';
export { bestTune, expectedStops, runtime } from './forecast';
export type { PlayerControl } from './session';
export type { LayerFrame, RaceControl, SessionLayer, SessionLayerFactory } from './view/control';
export { PauseChanged, RaceControlService, ResumeTick, SessionLayers, SessionStarted } from './view/control';
export type { CarModels } from './view/world';
export { CarModelsService } from './view/world';

export const raceSlice: Slice = { id: 'race', register: registerRace };
