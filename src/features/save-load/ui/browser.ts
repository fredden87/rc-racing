import type { SliceContext } from '@/shared';
import { SaveRequested } from '@/shared';
import type { StorageLike } from '../store';
import { createSaveStore, SAVE_KEY } from '../store';
import { SaveService } from '../types';

const DELAY = 400;

/** localStorage, or null where even asking for it throws (blocked cookies, some private modes). */
const browserStorage = (): StorageLike | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export const registerSaveLoad = (ctx: SliceContext): void => {
  const store = createSaveStore({ storage: browserStorage(), sections: ctx.saves.items, settings: ctx.settings });
  store.load();

  let timer: ReturnType<typeof setTimeout> | null = null;
  let dirty = false;
  const flush = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    if (dirty) dirty = !store.write();
  };
  const schedule = (): void => {
    dirty = true;
    if (timer === null) timer = setTimeout(flush, DELAY);
  };
  // Another tab of the game has saved: carry on from there instead of writing over it later.
  window.addEventListener('storage', (e) => {
    if (e.key === SAVE_KEY) store.sync();
  });
  ctx.bus.on(SaveRequested, schedule);
  ctx.settings.onChange(schedule);
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });

  ctx.services.provide(SaveService, {
    get persistent() {
      return store.persistent;
    },
    exportJson: () => store.exportJson(),
    importJson: (text) => {
      const error = store.importJson(text);
      if (error === null) dirty = false;
      return error;
    },
    wipe: () => {
      store.wipe();
      dirty = false;
    },
  });
};
