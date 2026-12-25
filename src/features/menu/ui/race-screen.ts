import { el } from '@/shared';
import { ActionPressed, GuestReset } from '@/features/input';
import { PauseChanged, RaceControlService } from '@/features/race';
import { ReplayService } from '@/features/replay';
import { ownTracks } from '@/features/tracks';
import type { ScreenBuilder } from './env';

/** The in-race root: nothing on screen until the pause menu. */
export const raceScreen: ScreenBuilder = (env, root) => {
  const { ctx, kit, flow, input } = env;
  const race = ctx.services.get(RaceControlService);
  if (!race.session) {
    // Not while the navigator is still mounting us.
    queueMicrotask(() => {
      if (ctx.nav.current === 'race' && !race.session) ctx.nav.go('menu');
    });
    return { back: null };
  }

  const render = (): void => {
    const session = race.session;
    if (!race.paused || race.resuming || !session) {
      root.replaceChildren();
      return;
    }
    const { mode, start } = session.config;
    const item = (label: string, key: string, act: () => void, cls = ''): HTMLElement =>
      kit.button(label, act, { key, class: cls });
    const finished = session.phase === 'finished' && flow.results !== null;
    const resume = item('Resume', 'resume', () => race.resume(), 'btn-primary');
    resume.dataset['main'] = '';
    const restartName = start === 'staggered' ? 'Restart heat' : mode === 'practice' || mode === 'trial' || mode === 'freestyle' ? 'Restart' : 'Restart race';
    root.replaceChildren(
      el(
        'div',
        { class: 'pause' },
        el(
          'div',
          { class: 'pause-box', attrs: { role: 'dialog', 'aria-label': 'Paused' } },
          el('h2', { text: 'Paused' }),
          el('p', { class: 'field-note', text: session.track.def.name }),
          resume,
          finished ? item('Results', 'results', () => ctx.nav.go('results')) : item(restartName, 'restart', () => flow.restart()),
          (mode === 'practice' || mode === 'trial') &&
            ctx.services.get(ReplayService).available &&
            item('Replay', 'replay', () => ctx.nav.go('replay', { from: 'race' })),
          mode === 'practice' && ownTracks().some((t) => t.id === session.track.def.id) && item('Drawing board', 'board', () => flow.leaveTo('track-builder', { layout: session.track.def.id })),
          item('Settings', 'settings', () => ctx.nav.go('settings', { from: 'race' })),
          item(mode === 'tutorial' ? 'Leave the lesson' : 'Quit to menu', 'quit', () => flow.leaveTo('menu')),
          mode === 'championship' && !finished && el('p', { class: 'field-note', text: 'Quitting now: this session does not count.' }),
        ),
      ),
    );
    input.rearm();
    input.focus();
  };

  const hidden = (): void => {
    if (document.visibilityState === 'hidden') race.setPaused(true);
  };
  document.addEventListener('visibilitychange', hidden);
  const offs = [
    ctx.bus.on(PauseChanged, render),
    ctx.bus.on(ActionPressed, (action) => {
      if (action === 'pause') race.togglePause();
      else if (action === 'reset' && !race.paused) {
        const player = race.session?.player;
        if (player) race.session?.requestReset(player.index);
      }
    }),
    ctx.bus.on(GuestReset, () => {
      const guest = race.session?.guest;
      if (guest && !race.paused) race.session?.requestReset(guest.index);
    }),
  ];
  render();
  hidden();

  return {
    back: null,
    dispose: () => {
      document.removeEventListener('visibilitychange', hidden);
      for (const off of offs) off();
    },
  };
};
