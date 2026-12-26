import { el, formatTime, ordinal } from '@/shared';
import { carById } from '@/features/cars';
import { ProgressionService } from '@/features/progression';
import { bestTire, driverName } from '@/features/race';
import type { Rally, RallyDef, RallyStage } from '@/features/rally';
import { nextStage, placeIn, RALLIES, rallyById, RallyService, standings } from '@/features/rally';
import { ReplayService } from '@/features/replay';
import { trackById } from '@/features/tracks';
import type { TireId } from '@/features/surfaces';
import type { Env, ScreenBuilder } from './env';
import { redraw } from './env';
import { planSoon } from './plan';
import { swapTires, tireName } from './tyres';

const RULES = [
  'Every stage is a couple of laps alone against the clock. The times of all stages are added up, and the lowest sum wins.',
  'A friend with the plan reads you the bends before you get there: 1 is the slowest, 6 is flat out, and a hairpin is a hairpin.',
  'Nobody else is on the track. The time you lose to them shows halfway round and at the line.',
  'Between two stages you may change tyres and setup. A stage is driven once.',
];
const LEVELS = { easy: 'Newcomers', medium: 'Club members', hard: 'Regulars' } as const;

const tireOf = (s: RallyStage): TireId => bestTire(trackById(s.trackId), s.weather);
const conditions = (s: RallyStage): string => `${trackById(s.trackId).name}, ${s.time}${s.weather === 'wet' ? ', wet' : ''}`;
const gap = (seconds: number): string => `+${seconds.toFixed(1)}`;

/** The stages of a rally with what is due, and the tyres for the next one. */
const stageList = (env: Env, def: RallyDef, next: number, refresh: () => void): HTMLElement =>
  el(
    'ol',
    { class: 'rounds' },
    ...def.stages.map((s, i) =>
      el(
        'li',
        { class: i < next ? 'is-done' : i === next ? 'is-next' : '' },
        planSoon(trackById(s.trackId)),
        el('b', { text: `${i + 1}. ${s.name}` }),
        el('span', { text: `${conditions(s)}. ${s.laps} laps, ${tireName(tireOf(s)).toLowerCase()} tyres` }),
        i === next && swapTires(env, tireOf(s), refresh),
      ),
    ),
  );

/** Before a rally: which one, how it works, and what awaits. */
export const rallyScreen: ScreenBuilder = (env, root, params) => {
  const { ctx, kit, flow } = env;
  const rallies = ctx.services.get(RallyService);
  const back = (): void => ctx.nav.go(params['from'] === 'records' ? 'records' : 'menu');
  // The first one the player has not won.
  let id = params['rally'] ?? RALLIES.find((r) => rallies.best(r.id)?.place !== 1)?.id ?? RALLIES[0]?.id ?? '';
  const render = (): Node[] => {
    const def = rallyById(id);
    const ride = flow.ride();
    const car = carById(ride.carId);
    const best = rallies.best(id);
    const refresh = (): void => redraw(env, root, render);
    const fact = (label: string, value: string): Node[] => [el('dt', { text: label }), el('dd', { text: value })];
    const start = kit.button('To the first stage', () => flow.startRally(def), { class: 'btn-primary', key: 'start' });
    start.dataset['main'] = '';
    return [
      el(
        'div',
        { class: 'page' },
        el(
          'header',
          { class: 'page-head' },
          kit.button('Back', back, { class: 'btn-quiet', key: 'back', sound: 'back' }),
          el('h2', { text: 'Rally' }),
          el('span', { class: `tag tag-${ride.power}`, text: `${car.name} / ${ride.power === 'nitro' ? 'Nitro' : 'Electric'}` }),
        ),
        el(
          'div',
          { class: 'page-body', attrs: { 'data-scroll': '' } },
          el(
            'div',
            { class: 'columns' },
            el(
              'section',
              { class: 'setup-options' },
              kit.field(
                'Rally',
                kit.segmented('rally', RALLIES.map((r) => ({ value: r.id, label: r.name.replace(' Rally', '') })), id, (v) => {
                  id = v;
                  refresh();
                }),
              ),
              el('p', { class: 'blurb', text: def.blurb }),
              el(
                'dl',
                { class: 'facts' },
                ...fact('Against', `Five ${LEVELS[def.difficulty].toLowerCase()} in the same kind of car`),
                ...fact('Prizes', `${def.purse.join(', ')} credits`),
                ...fact('Your best', best ? `${ordinal(best.place)}, ${formatTime(best.total, 1)}` : 'Not driven yet'),
              ),
              kit.field('How it works', el('ul', { class: 'rules' }, ...RULES.map((text) => el('li', { text })))),
            ),
            el('section', { class: 'setup-options' }, kit.field('Stages', stageList(env, def, 0, refresh))),
          ),
        ),
        el('footer', { class: 'page-foot' }, el('span', { class: 'foot-note', text: `${def.stages.length} stages` }), kit.button('Garage', () => flow.leaveTo('garage'), { class: 'btn-quiet', key: 'garage' }), start),
      ),
    ];
  };
  redraw(env, root, render);
  return { back };
};

/** What the last stage did to the player's rally. */
export const stageVerdict = (rally: Pick<Rally, 'def' | 'driven' | 'seed'>): string => {
  const overall = standings(rally);
  const place = 1 + overall.findIndex((o) => o.isPlayer);
  const [first, second] = overall;
  const own = overall[place - 1];
  if (!first || !second || !own) return '';
  const last = rally.driven.at(-1) ?? [];
  const stagePlace = 1 + last.findIndex((t) => t.isPlayer);
  if (placeIn(rally) !== null) return place === 1 ? `The rally is yours, by ${(second.total - own.total).toFixed(1)} s` : `${ordinal(place)}, ${(own.total - first.total).toFixed(1)} s short of ${first.name}`;
  if (place === 1) return stagePlace === 1 ? `Quickest, and you lead by ${(second.total - own.total).toFixed(1)} s` : `Still in the lead, by ${(second.total - own.total).toFixed(1)} s`;
  return stagePlace === 1 ? `Stage won. ${(own.total - first.total).toFixed(1)} s to ${first.name}` : `${ordinal(stagePlace)} on the stage, ${(own.total - first.total).toFixed(1)} s to make up`;
};

/** After a stage: its times, the rally so far, and the way to the next one. */
export const stageScreen: ScreenBuilder = (env, root) => {
  const { ctx, kit, flow } = env;
  const { last } = ctx.services.get(RallyService);
  if (!last) {
    queueMicrotask(() => {
      if (ctx.nav.current === 'stage') flow.leaveTo('menu');
    });
    return { back: null };
  }
  const { rally, record, earned } = last;
  const { def, driven } = rally;
  const ahead = nextStage(rally);
  const render = (): Node[] => {
    const button = (label: string, key: string, act: () => void): HTMLElement => kit.button(label, act, { key });
    const main = ahead ? button(`Stage ${driven.length + 1}`, 'again', () => flow.nextStage()) : button('Drive it again', 'again', () => flow.startRally(def));
    main.classList.add('btn-primary');
    main.dataset['main'] = '';
    const times = driven.at(-1) ?? [];
    const overall = standings(rally);
    const sheet = (rows: readonly { readonly name: string; readonly isPlayer: boolean; readonly time: number }[]): HTMLElement =>
      el(
        'table',
        { class: 'sheet' },
        el('thead', {}, el('tr', {}, el('th', { text: '' }), el('th', { class: 'grow', text: 'Driver' }), el('th', { text: 'Time' }), el('th', { text: 'Gap' }))),
        el(
          'tbody',
          {},
          ...rows.map((r, i) =>
            el('tr', { class: r.isPlayer ? 'is-me' : '' }, el('td', { text: String(i + 1) }), el('td', { class: 'grow', text: r.isPlayer ? driverName(ctx.settings) : r.name }), el('td', { text: formatTime(r.time, 1) }), el('td', { text: i === 0 ? '' : gap(r.time - (rows[0]?.time ?? 0)) })),
          ),
        ),
      );
    return [
      el(
        'div',
        { class: 'page page-results' },
        el('header', { class: 'page-head' }, el('h2', { text: def.name }), el('span', { class: 'foot-note', text: `Stage ${driven.length} of ${def.stages.length}` })),
        el(
          'div',
          { class: 'page-body', attrs: { 'data-scroll': '' } },
          el('p', { class: 'headline', text: stageVerdict(rally) }),
          el(
            'div',
            { class: 'columns' },
            el(
              'section',
              { class: 'pay' },
              el('h3', { text: !ahead ? 'Final result' : driven.length > 1 ? 'After all stages so far' : `Stage 1, ${def.stages[0]?.name ?? ''}` }),
              sheet(overall.map((o) => ({ ...o, time: o.total }))),
              record && el('p', { class: 'field-note', text: 'Your quickest time for this rally.' }),
              ...(earned.length > 0
                ? [
                    el('h3', { text: 'Credits' }),
                    el(
                      'ul',
                      {},
                      ...earned.map((i) => el('li', {}, el('span', { text: i.label }), el('b', { text: `+${i.amount}` }))),
                      el('li', { class: 'pay-total' }, el('span', { text: `Earned. Balance ${ctx.services.get(ProgressionService).credits}` }), el('b', { text: `+${earned.reduce((sum, i) => sum + i.amount, 0)}` })),
                    ),
                  ]
                : []),
              ...(driven.length > 1 ? [el('h3', { text: `Stage ${driven.length}, ${def.stages[driven.length - 1]?.name ?? ''}` }), sheet(times)] : []),
            ),
            el('section', {}, el('h3', { text: 'Stages' }), stageList(env, def, driven.length, () => redraw(env, root, render))),
          ),
        ),
        el(
          'footer',
          { class: 'page-foot' },
          button('Menu', 'menu', () => flow.leaveTo('menu')),
          ctx.services.get(ReplayService).available && button('Replay', 'replay', () => ctx.nav.go('replay', { from: 'stage' })),
          !ahead && button('Another rally', 'setup', () => flow.leaveTo('rally')),
          main,
        ),
      ),
    ];
  };
  redraw(env, root, render);
  return { back: null };
};
