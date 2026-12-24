import type { Slice } from '@/shared';
import { registerTimeTrial } from './view/layer';

export type { TimeTrials, TrialRecord } from './types';
export { TimeTrialService, TrialRecordSet } from './types';

export const timeTrialSlice: Slice = { id: 'time-trial', register: registerTimeTrial };
