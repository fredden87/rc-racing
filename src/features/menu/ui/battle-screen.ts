import { el } from '@/shared';
import type { Battle } from '@/features/drift-night';
import { DriftNightService, leadsNext, outcome, RIVALS, totals } from '@/features/drift-night';
import { ProgressionService } from '@/features/progression';
import type { DriftRun } from '@/features/race';
import { DRIFT_POINTS } from '@/features/race';
import { ReplayService } from '@/features/replay';
import type { ScreenBuilder } from './env';

/** Where a battle stands, from the player's side. */
export const battleStory = (battle: Battle): string => {
  const { mine, theirs } = totals(battle);
  const name = RIVALS[battle.rival]?.name.split(' ')[0] ?? 'They';
  const gap = Math.abs(mine - theirs);
  const points = `${gap} ${gap === 1 ? 'point' : 'points'}`;
  const end = outcome(battle);
  if (end === 'won') return `You beat ${name} by ${points}`;
  if (end === 'lost') return `${name} wins by ${points}`;
  const next = leadsNext(battle) ? 'Now you lead' : 'Now you chase';
  if (battle.runs.length > 0 && battle.runs.length % 2 === 0) return 'All level. One more time';
  return gap === 0 ? `Level. ${next}` : mine > theirs ? `${points} up. ${next}` : `${points} down. ${next}`;
};

const lapRows = (run: DriftRun): HTMLElement[] =>
  run.laps.map((l, i) =>
    el(
      'tr',
      {},
      el('td', { class: 'grow', text: l.spoiled ? `${i + 1}, ${l.spoiled === 'spin' ? 'spin' : 'marshal'}` : String(i + 1) }),
      el('td', { text: String(Math.round((l.near ?? l.line) * DRIFT_POINTS.line)) }),
      el('td', { text: String(Math.round(l.angle * DRIFT_POINTS.angle)) }),
      el('td', { text: String(Math.round(l.style * DRIFT_POINTS.style)) }),
      el('td', { text: String(l.points) }),
    ),
  );

/** After each run of a battle: what both got, and who is ahead. */
export const battleScreen: ScreenBuilder = (env, root) => {
  const { ctx, kit, flow } = env;
  const { battle, twin } = ctx.services.get(DriftNightService);
  const run = twin?.session.drift;
  if (!battle || !twin || !run?.twin) {
    queueMicrotask(() => {
      if (ctx.nav.current === 'battle-card') flow.leaveTo('menu');
    });
    return { back: null };
  }
  const rival = RIVALS[battle.rival];
  const them = rival?.name ?? '';
  const end = outcome(battle);
  const { mine, theirs } = totals(battle);
  const button = (label: string, key: string, act: () => void): HTMLElement => kit.button(label, act, { key });
  const above = RIVALS[battle.rival + 1];
  const main =
    end === null
      ? button(leadsNext(battle) ? 'Next run, you lead' : 'Next run, you chase', 'next', () => flow.nextTwin())
      : end === 'won' && above
        ? button(`Meet ${above.name}`, 'next', () => flow.startTwin(battle.rival + 1, battle.time))
        : button('Once more', 'next', () => flow.startTwin(battle.rival, battle.time));
  main.classList.add('btn-primary');
  main.dataset['main'] = '';
  const sheet = (title: string, of: DriftRun): HTMLElement[] => [
    el('h3', { text: title }),
    el(
      'table',
      { class: 'sheet' },
      el('thead', {}, el('tr', {}, el('th', { class: 'grow', text: 'Lap' }), el('th', { text: of.twin?.leads ? 'Line' : 'Close' }), el('th', { text: 'Angle' }), el('th', { text: 'Style' }), el('th', { text: 'Points' }))),
      el('tbody', {}, ...lapRows(of)),
    ),
  ];
  root.append(
    el(
      'div',
      { class: 'page page-results' },
      el('header', { class: 'page-head' }, el('h2', { text: `You against ${them}` }), el('span', { class: 'foot-note', text: 'Twin battle' })),
      el(
        'div',
        { class: 'page-body', attrs: { 'data-scroll': '' } },
        el('p', { class: 'headline', text: battleStory(battle) }),
        el(
          'div',
          { class: 'columns' },
          el(
            'section',
            { class: 'pay' },
            el('h3', { text: 'The battle' }),
            el(
              'table',
              { class: 'sheet' },
              el('thead', {}, el('tr', {}, el('th', { class: 'grow', text: 'Run' }), el('th', { text: 'You' }), el('th', { text: them }))),
              el(
                'tbody',
                {},
                ...battle.runs.map((r, i) => el('tr', {}, el('td', { class: 'grow', text: `${i + 1}, you ${r.leads ? 'lead' : 'chase'}` }), el('td', { text: String(r.mine) }), el('td', { text: String(r.theirs) }))),
                el('tr', { class: 'is-me' }, el('td', { class: 'grow', text: 'Together' }), el('td', { text: String(mine) }), el('td', { text: String(theirs) })),
              ),
            ),
            ...(twin.earned.length > 0
              ? [
                  el('h3', { text: 'Credits' }),
                  el(
                    'ul',
                    {},
                    ...twin.earned.map((i) => el('li', {}, el('span', { text: i.label }), el('b', { text: `+${i.amount}` }))),
                    el('li', { class: 'pay-total' }, el('span', { text: `Earned. Balance ${ctx.services.get(ProgressionService).credits}` }), el('b', { text: `+${twin.earned.reduce((sum, i) => sum + i.amount, 0)}` })),
                  ),
                ]
              : []),
          ),
          el('section', {}, ...sheet(`This run, you ${run.twin.leads ? 'in front' : 'behind'}`, run), ...sheet(them, run.twin.other)),
        ),
      ),
      el(
        'footer',
        { class: 'page-foot' },
        button('Menu', 'menu', () => flow.leaveTo('menu')),
        ctx.services.get(ReplayService).available && button('Replay', 'replay', () => ctx.nav.go('replay', { from: 'battle-card' })),
        end !== null && button('Drift night', 'setup', () => flow.leaveTo('drift', { kind: 'twin' })),
        main,
      ),
    ),
  );
  env.input.focus();
  return { back: null };
};
