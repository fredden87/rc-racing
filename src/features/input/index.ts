import type { Slice } from '@/shared';
import { PlayerInputService } from './types';
import { createPlayerInput } from './ui/devices';

export type { Action, Control, Device, PlayerInput } from './types';
export { ActionPressed, PlayerInputService } from './types';

export const inputSlice: Slice = {
  id: 'input',
  register: (ctx) => {
    ctx.services.provide(PlayerInputService, createPlayerInput(ctx));
  },
};
export { activePad } from './ui/pad';
