import { SessionLayers } from '@/features/race';
import type { Slice } from '@/shared';
import { createEffectsLayer } from './view/layer';

export { dirtAfter, markStrength, smokeRate, SPRAY, throwing } from './emission';
export type { SurfaceSpray } from './emission';
export { createMarks } from './marks';
export type { Marks } from './marks';
export { createEmission, createParticles } from './particles';
export type { Emission, ParticleKind, Particles } from './particles';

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
