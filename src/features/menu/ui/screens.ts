import type { SliceContext } from '@/shared';
import { addStyles } from '@/shared';
import { createMenuInput } from '@/features/input';
import { RaceControlService } from '@/features/race';
import { createClubBook } from '../club-night';
import { createPaceBook } from '../pace';
import type { Choices } from '../event';
import { DEFAULT_CHOICES, parseChoices } from '../event';
import { championshipScreen } from './championship-screen';
import { calendarScreen } from './calendar-screen';
import { clubScreen } from './club-screen';
import { registerAfterFlag } from './after-flag';
import { createDemo } from './demo';
import { dutyScreen } from './duty-screen';
import { crawlCardScreen, crawlScreen } from './crawl-screen';
import { battleScreen } from './battle-screen';
import { driftCardScreen, driftScreen } from './drift-screen';
import { dragScreen, slipScreen } from './drag-screen';
import { freestyleScreen, judgesScreen } from './freestyle-screen';
import type { Env, ScreenBuilder, ScreenView } from './env';
import { createFlow } from './flow';
import { watchFullscreen } from './fullscreen';
import { createKit } from './kit';
import { mainScreen } from './main-screen';
import { registerDisplay } from './display';
import { raceScreen } from './race-screen';
import { rallyScreen, stageScreen } from './rally-screen';
import { recordsScreen } from './records-screen';
import { resultsScreen } from './results-screen';
import { settingsScreen } from './settings-screen';
import { sponsorsScreen } from './sponsors-screen';
import { setupScreen } from './setup-screen';
import { MENU_CSS } from './style';

/** Screens the background race plays behind. */
const BACKDROP: readonly string[] = ['menu', 'setup', 'club', 'championship', 'calendar', 'records', 'sponsors', 'settings', 'freestyle', 'drag', 'crawl', 'drift', 'rally'];

export const registerMenu = (ctx: SliceContext): void => {
  addStyles('menu', MENU_CSS);
  for (const [id, label, hint] of [
    ['driving.steering', 'Steering assist', 'Best use of the front tyres, catches slides, lines up for jumps'],
    ['driving.stability', 'Stability control', 'Anti-lock brakes, traction control, spin damping, keeps the car on its wheels and a nitro engine on its revs'],
  ] as const)
    ctx.settings.add({ id, kind: 'slider', group: 'Driving', label, hint, min: 0, max: 1, step: 0.05, initial: 0.5 });
  registerDisplay(ctx);

  let choices: Choices = DEFAULT_CHOICES;
  ctx.saves.add({
    id: 'menu',
    version: 1,
    dump: () => choices,
    load: (data) => {
      choices = parseChoices(data);
    },
    reset: () => {
      choices = DEFAULT_CHOICES;
    },
  });

  const club = createClubBook();
  ctx.saves.add({ id: 'club-night', version: 1, dump: club.dump, load: club.load, reset: club.reset });

  const race = ctx.services.get(RaceControlService);
  const demo = createDemo(ctx);
  registerAfterFlag(ctx);
  const kit = createKit(ctx);
  const input = createMenuInput(kit.sound);
  const paces = createPaceBook();
  ctx.saves.add({ id: 'race-pace', version: 1, dump: paces.dump, load: paces.load, reset: paces.reset });
  const flow = createFlow(ctx, demo, club, paces);
  const env: Env = {
    ctx,
    kit,
    input,
    flow,
    club,
    choices: () => choices,
    choose: (change) => {
      choices = { ...choices, ...change };
      ctx.requestSave();
    },
  };

  watchFullscreen(ctx);
  let view: ScreenView | null = null;
  const add = (id: string, build: ScreenBuilder): void =>
    ctx.screens.add({
      id,
      mount: (root, params) => {
        // The root is known before the screen fills itself, so that it can place the focus.
        input.attach(root, null);
        const mounted = build(env, root, params);
        view = mounted;
        input.attach(root, mounted.back);
        // Back on the front page after a race: a new one for the backdrop, once the page has painted.
        if (id === 'menu')
          setTimeout(() => {
            if (ctx.nav.current === 'menu') demo.start();
          }, 60);
        return () => {
          mounted.dispose?.();
          if (view === mounted) view = null;
        };
      },
    });
  add('menu', mainScreen);
  add('setup', setupScreen);
  add('club', clubScreen);
  add('championship', championshipScreen);
  add('calendar', calendarScreen);
  add('records', recordsScreen);
  add('sponsors', sponsorsScreen);
  add('settings', settingsScreen);
  add('race', raceScreen);
  add('results', resultsScreen);
  add('duty', dutyScreen);
  add('freestyle', freestyleScreen);
  add('judges', judgesScreen);
  add('drag', dragScreen);
  add('slip', slipScreen);
  add('drift', driftScreen);
  add('drift-card', driftCardScreen);
  add('battle-card', battleScreen);
  add('crawl', crawlScreen);
  add('crawl-card', crawlCardScreen);
  add('rally', rallyScreen);
  add('stage', stageScreen);

  ctx.systems.add({
    id: 'menu',
    // After the race system, so the flow sees what this frame's steps did.
    order: 20,
    update: (dt) => {
      const screen = ctx.nav.current;
      // Screens of other slices get the stage to themselves.
      const { session } = race;
      if (session && demo.owns(session) && !BACKDROP.includes(screen)) demo.stop();
      flow.tick(dt);
      demo.tick();
      view?.tick?.(dt);
      input.poll(dt);
    },
  });
};
