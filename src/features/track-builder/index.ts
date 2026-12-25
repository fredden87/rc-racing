import type { Slice } from '@/shared';
import { createLayoutStore } from './store';
import { registerBuilderScreen } from './ui/screen';

/** Screen 'track-builder': the drawing board for layouts of the player's own. */
export const trackBuilderSlice: Slice = {
  id: 'track-builder',
  register: (ctx) => {
    const store = createLayoutStore(() => ctx.requestSave());
    ctx.saves.add({ id: 'layouts', version: 1, dump: store.dump, load: store.load, reset: store.reset });
    registerBuilderScreen(ctx, store);
  },
};
