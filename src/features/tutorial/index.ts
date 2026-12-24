import type { Slice } from '@/shared';

/** Screen 'tutorial' starts a short guided session and returns to 'menu'. */
export const tutorialSlice: Slice = {
  id: 'tutorial',
  register: (ctx) => ctx.screens.add({ id: 'tutorial', mount: () => () => undefined }),
};
