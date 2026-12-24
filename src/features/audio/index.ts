import type { Slice } from '@/shared';
import { registerAudio } from './view/system';

export const audioSlice: Slice = { id: 'audio', register: registerAudio };
