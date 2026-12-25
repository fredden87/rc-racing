import type { Slice } from '@/shared';
import { registerAudio } from './view/system';

export { Spoken } from './spoken';

export const audioSlice: Slice = { id: 'audio', register: registerAudio };
