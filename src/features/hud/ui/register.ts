import type { SliceContext } from '@/shared';
import { addStyles } from '@/shared';
import { SessionLayers } from '@/features/race';
import { createBoard } from './board';
import { HUD_CSS } from './style';

export const registerHud = (ctx: SliceContext): void => {
  addStyles('hud', HUD_CSS);
  ctx.settings.add({
    id: 'hud.touch',
    kind: 'choice',
    group: 'Controls',
    label: 'On-screen controls',
    hint: 'Auto shows them on touch screens',
    initial: 'auto',
    options: [
      { value: 'auto', label: 'Auto' },
      { value: 'on', label: 'On' },
      { value: 'off', label: 'Off' },
    ],
  });
  // A coarse main pointer, or any real touch so far (laptops with touch screens).
  let touched = window.matchMedia('(pointer: coarse)').matches;
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'touch') touched = true;
    },
    { capture: true, passive: true },
  );
  const wantsTouch = (): boolean => {
    const mode = ctx.settings.choice('hud.touch');
    return mode === 'on' || (mode === 'auto' && touched);
  };

  ctx.services.get(SessionLayers).add({
    id: 'hud',
    order: 40,
    // An AI-only session, such as the race behind the menu, has nobody to inform.
    create: (session) => (session.player ? createBoard(ctx, session, session.player, wantsTouch) : null),
  });
};
