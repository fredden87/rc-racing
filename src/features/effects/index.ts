import { SessionLayers } from '@/features/race';
import type { Slice } from '@/shared';
import { createEffectsLayer } from './view/layer';

export const effectsSlice: Slice = {
  id: 'effects',
  register: (ctx) => {
    ctx.services.get(SessionLayers).add({
      id: 'effects',
      order: 20,
      create: (session, stage) => createEffectsLayer(ctx, session, stage),
    });
  },
};
