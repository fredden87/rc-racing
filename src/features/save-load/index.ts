import type { Slice } from '@/shared';
import { registerSaveLoad } from './ui/browser';

export type { SaveFile } from './types';
export { SaveService } from './types';
export type { SaveStore, SaveStoreOptions, StorageLike } from './store';
export { BACKUP_KEY, BACKUP_KEYS, createSaveStore, SAVE_FORMAT, SAVE_KEY, SAVE_VERSION } from './store';

/** Registered last: by then every slice has added its save sections and settings. */
export const saveLoadSlice: Slice = { id: 'save-load', register: registerSaveLoad };
