import type { Slice } from '@/shared';
import { registerSaveLoad } from './ui/browser';

export { SaveService } from './types';

/** Registered last: by then every slice has added its save sections and settings. */
export const saveLoadSlice: Slice = { id: 'save-load', register: registerSaveLoad };
