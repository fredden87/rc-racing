import { el } from '@/shared';
import { ActionPressed, GuestReset } from '@/features/input';
import { PauseChanged, RaceControlService } from '@/features/race';
import { ReplayService } from '@/features/replay';
import { ownTracks } from '@/features/tracks';
import type { ScreenBuilder } from './env';

/** The way past the rest of the race is offered once "Finished" has been read, s. */
const OFFERED = 2;
/** How much faster the rest then runs: as fast as the clock of the simulation takes at 60 pictures a second. */
const WIND = 6;

/** The in-race root: nothing on screen until the pause menu, or until everybody at the controls is home. */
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

  /** Seconds that everybody at the controls has been home while others still race. */
  let home = 0;
  let winding = false;
  const wind = (on: boolean): void => {
    winding = on;
    race.setTimeScale(on ? WIND : 1);
    render();
  };

  const render = (): void => {
    const session = race.session;
    if (!race.paused || race.resuming || !session) {
      if (home < OFFERED || winding) {
        root.replaceChildren();
        return;
      }
      const skip = kit.button('On to the result', () => wind(true), { class: 'race-skip', key: 'skip' });
      skip.dataset['main'] = '';
      root.replaceChildren(skip);
      input.rearm();
      input.focus();
      return;
    }
    const { mode, start } = session.config;
    const item = (label: string, key: string, act: () => void, cls = ''): HTMLElement =>
      kit.button(label, act, { key, class: cls });
    const finished = session.phase === 'finished' && flow.results !== null;
    const resume = item('Resume', 'resume', () => race.resume(), 'btn-primary');
    resume.dataset['main'] = '';
    const restartName = start === 'staggered' ? 'Restart heat' : mode === 'practice' || mode === 'trial' || mode === 'freestyle' || mode === 'drag' || mode === 'crawl' || mode === 'drift' ? 'Restart' : 'Restart race';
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
          // On a drag night a pass is driven once, and so is a stage of a rally.
          finished ? item('Results', 'results', () => ctx.nav.go('results')) : mode !== 'rally' && !(mode === 'drift' && session.competitors.length > 1) && (mode !== 'drag' || session.guest !== null) && item(restartName, 'restart', () => flow.restart()),
          (mode === 'practice' || mode === 'trial') &&
            ctx.services.get(ReplayService).available &&
            item('Replay', 'replay', () => ctx.nav.go('replay', { from: 'race' })),
          mode === 'practice' && ownTracks().some((t) => t.id === session.track.def.id) && item('Drawing board', 'board', () => flow.leaveTo('track-builder', { layout: session.track.def.id })),
          item('Settings', 'settings', () => ctx.nav.go('settings', { from: 'race' })),
          item(mode === 'tutorial' ? 'Leave the lesson' : 'Quit to menu', 'quit', () => flow.leaveTo('menu')),
          mode === 'drift' && session.competitors.length > 1 && el('p', { class: 'field-note', text: 'Quitting now ends the battle.' }),
          mode === 'drag' && !session.guest && el('p', { class: 'field-note', text: 'Quitting now ends your evening.' }),
          mode === 'rally' && el('p', { class: 'field-note', text: 'Quitting now ends your rally.' }),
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
    tick: (dt) => {
      const session = race.session;
      if (!session || race.paused) return;
      const people = [session.player, session.guest].flatMap((c) => c ?? []);
      if (session.phase === 'racing' && people.length > 0 && people.every((c) => c.finished)) {
        const before = home;
        home += dt;
        if (before < OFFERED && home >= OFFERED) render();
      } else if (home > 0) {
        home = 0;
        wind(false);
      }
    },
    dispose: () => {
      if (winding) race.setTimeScale(1);
      document.removeEventListener('visibilitychange', hidden);
      for (const off of offs) off();
    },
  };
};
