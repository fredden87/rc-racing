import type { Slice } from '@/shared';
import { PlayerInputService } from './types';
import { createPlayerInput } from './ui/devices';

export type { Action, Control, Device, Hands, PlayerInput } from './types';
export { ActionPressed, GuestReset, PlayerInputService } from './types';

export const inputSlice: Slice = {
  id: 'input',
  register: (ctx) => {
    ctx.services.provide(PlayerInputService, createPlayerInput(ctx));
  },
};
export type { MenuInput } from './ui/focus';
export { GUEST_KEYS } from './bindings';
export { createRamp } from './ramp';
export { createMenuInput } from './ui/focus';
export { activePad } from './ui/pad';
