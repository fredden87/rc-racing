import type { Slice } from '@/shared';
import { registerTutorial } from './ui/screen';

/** Screen 'tutorial' starts a short guided session and returns to 'menu'. */
export const tutorialSlice: Slice = { id: 'tutorial', register: registerTutorial };
