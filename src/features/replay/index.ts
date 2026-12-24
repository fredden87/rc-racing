import type { Slice } from '@/shared';
import { defineService } from '@/shared';

export interface Replay {
  /** True once the last session recorded enough to watch. Screen 'replay' plays it and returns to 'results'. */
  readonly available: boolean;
}
export const ReplayService = defineService<Replay>('replay');

export const replaySlice: Slice = {
  id: 'replay',
  register: (ctx) => {
    ctx.services.provide(ReplayService, { available: false });
    ctx.screens.add({ id: 'replay', mount: () => () => undefined });
  },
};
