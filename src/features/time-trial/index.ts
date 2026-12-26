import type { Slice } from '@/shared';
import { registerTimeTrial } from './view/layer';

export type { TimeTrials, TrialRecord } from './types';
export type { Mark } from './board';
export { beaten, marksOf, newlyBeaten, nextMark, quickestCars } from './board';
export { tryOut } from './own-marks';
export { TimeTrialService, TrialRecordSet } from './types';

export const timeTrialSlice: Slice = { id: 'time-trial', register: registerTimeTrial };
