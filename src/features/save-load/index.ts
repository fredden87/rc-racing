import type { Slice } from '@/shared';
import { defineService } from '@/shared';

export interface SaveFile {
  /** False when the browser refuses storage: the game runs, nothing is kept. */
  readonly persistent: boolean;
  exportJson(): string;
  /** Applies an exported file. Returns an error message for the player, or null. */
  importJson(text: string): string | null;
  /** Back to a fresh game. */
  wipe(): void;
}
export const SaveService = defineService<SaveFile>('save');

export const saveLoadSlice: Slice = {
  id: 'save-load',
  register: (ctx) => {
    ctx.services.provide(SaveService, { persistent: false, exportJson: () => '{}', importJson: () => 'Not available', wipe: () => undefined });
  },
};
