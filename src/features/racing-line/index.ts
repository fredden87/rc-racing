import type { Slice } from '@/shared';
import { registerRacingLine } from './view/layer';

/** Shows newcomers the way round the track, and where to brake. */
export const racingLineSlice: Slice = { id: 'racing-line', register: registerRacingLine };
