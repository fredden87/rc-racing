import { el } from '@/shared';
import { carById } from '@/features/cars';
import type { JumpNote } from '@/features/freestyle';
import { FreestyleService, LEVELS, RUN_SECONDS } from '@/features/freestyle';
import { GarageService } from '@/features/garage';
import { ProgressionService } from '@/features/progression';
import { ReplayService } from '@/features/replay';
import { friendName } from '@/features/race';
import { JUMP_YARD } from '@/features/tracks';
import type { ScreenBuilder } from './env';
import { redraw } from './env';
import { guestFields } from './guest-fields';
import { drawPlan } from './plan';
import { TIME_NAMES, TIMES } from './times';

const RULES = [
  'In the air the throttle turns the car over backwards and the brake forwards. Hold it for a whole turn.',
  'Let go in time: the car then finds its wheels by itself, as long as there is air left.',
  'Two turns pay three times as much, but they need a quick run-up.',
  'The judges get bored: a trick they have seen on the same ramp pays less each time.',
  'Every jump landed in a row adds a tenth, up to half as much again. A crash ends the row.',
];

/** Before a run in the jump yard: what counts, who else jumps, and what they jump for. */
export const freestyleScreen: ScreenBuilder = (env, root, params) => {
  const { ctx, kit, flow } = env;
  const jam = ctx.services.get(FreestyleService);
  const back = (): void => ctx.nav.go(params['from'] === 'records' ? 'records' : 'menu');
  const render = (): Node[] => {
    const ride = flow.ride();
    const car = carById(ride.carId);
    const wanted = env.choices().time;
    const time = JUMP_YARD.times.includes(wanted) ? wanted : (JUMP_YARD.times[0] ?? 'noon');
    const { level, landed, best } = jam;
    const fact = (label: string, value: string): Node[] => [el('dt', { text: label }), el('dd', { text: value })];
    const above = LEVELS[LEVELS.indexOf(level) + 1];
    const start = kit.button('Into the yard', () => flow.startFreestyle(time, env.choices()), { class: 'btn-primary', key: 'start' });
    start.dataset['main'] = '';
    return [
      el(
        'div',
        { class: 'page' },
        el(
          'header',
          { class: 'page-head' },
          kit.button('Back', back, { class: 'btn-quiet', key: 'back', sound: 'back' }),
          el('h2', { text: 'Freestyle' }),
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
              { class: 'setup-preview' },
              drawPlan(JUMP_YARD).node,
              el('p', { class: 'blurb', text: JUMP_YARD.blurb }),
              el(
                'dl',
                { class: 'facts' },
                ...fact('A run', `${RUN_SECONDS} s`),
                ...fact('Best run', best > 0 ? `${best} points` : 'None yet'),
                ...(env.choices().guest === 'none' ? [...fact('Tonight against', level.name), ...fact('Prizes', `${level.purse.join(', ')} credits`)] : fact('Tonight against', friendName(ctx.settings))),
                ...(above && env.choices().guest === 'none' ? fact('Next', `${above.name}, from ${above.from} points`) : []),
                ...[...landed].flatMap(([name, n]) => fact(name, String(n))),
              ),
            ),
            el(
              'section',
              { class: 'setup-options' },
              kit.field('How it works', el('ul', { class: 'rules' }, ...RULES.map((text) => el('li', { text })))),
              kit.field(
                'Time of day',
                kit.segmented('time', TIMES.filter((t) => JUMP_YARD.times.includes(t)).map((t) => ({ value: t, label: TIME_NAMES[t] })), time, (v) => {
                  env.choose({ time: v });
                  redraw(env, root, render);
                }),
              ),
              kit.field(
                `${car.name} power`,
                kit.segmented('power', [{ value: 'electric' as const, label: 'Electric' }, { value: 'nitro' as const, label: 'Nitro' }], ride.power, (to) => {
                  ctx.services.get(GarageService).setPower(ride.carId, to);
                  redraw(env, root, render);
                }),
                ride.power === 'nitro' ? 'Flies further, which is what two turns need, and comes down harder.' : 'Up to speed at once, so that every ramp is a safe turn.',
              ),
              ...guestFields(env, car.id, 'Lent by the club. You jump at the same time, against each other alone: no list, no prizes.', () => redraw(env, root, render)),
            ),
          ),
        ),
        el('footer', { class: 'page-foot' }, el('span', { class: 'foot-note', text: JUMP_YARD.name }), kit.button('Garage', () => flow.leaveTo('garage'), { class: 'btn-quiet', key: 'garage' }), start),
      ),
    ];
  };
  redraw(env, root, render);
  return { back };
};

const verdict = (place: number, notes: readonly JumpNote[]): string => {
  const missed = notes.filter((n) => n.kind === 'crashed');
  if (notes.length === 0) return 'The judges are still waiting for a jump';
  if (place === 1) return 'The yard is yours';
  if (missed.length > notes.length / 2) return missed.filter((n) => n.wide).length > missed.length / 2 ? 'Straighten the car before the ramp' : 'Let go of the trigger a little sooner';
  if (notes.every((n) => n.kind === 'landed' && n.name === 'Big air')) return 'High, but the judges want to see it turn over';
  return place <= 3 ? 'A place among the first three' : 'Show them something they have not seen yet';
};

const duelVerdict = (mine: number, theirs: number, me: string, friend: string): string =>
  mine === theirs ? (mine === 0 ? 'The judges are still waiting for a jump' : 'Nothing between you') : `${mine > theirs ? me : friend} takes the yard by ${Math.abs(mine - theirs)}`;

/** After a run: the list of the evening, and every jump. */
export const judgesScreen: ScreenBuilder = (env, root) => {
  const { ctx, kit, flow } = env;
  const { last, best } = ctx.services.get(FreestyleService);
  if (!last) {
    queueMicrotask(() => {
      if (ctx.nav.current === 'judges') flow.leaveTo('menu');
    });
    return { back: null };
  }
  const { score, notes, level, rivals, duel, place, record, earned, session } = last;
  const button = (label: string, key: string, act: () => void): HTMLElement => kit.button(label, act, { key });
  const again = button('Another run', 'again', () => flow.startFreestyle(session.config.time, env.choices()));
  again.classList.add('btn-primary');
  again.dataset['main'] = '';
  const me = session.player?.entry;
  const theirs = session.guest?.entry;
  const mine = { name: me?.name ?? '', carId: me?.carId ?? '', score, me: true };
  const others = duel ? [{ name: duel.name, carId: theirs?.carId ?? '', score: duel.score }] : rivals;
  const list = [...others.slice(0, place - 1), mine, ...others.slice(place - 1)];
  const heads = (...names: string[]): HTMLElement => el('thead', {}, el('tr', {}, ...names.map((text, i) => el('th', { class: i === 1 ? 'grow' : '', text }))));
  const jumpSheet = (title: string, jumps: readonly JumpNote[]): HTMLElement =>
    el(
      'section',
      {},
      el('h3', { text: title }),
      el(
        'table',
        { class: 'sheet' },
        heads('', 'Trick', 'Air', 'Landing', 'Points'),
        el(
          'tbody',
          {},
          ...jumps.map((n, i) =>
            el('tr', {}, el('td', { text: String(i + 1) }), el('td', { class: 'grow', text: n.name }), el('td', { text: `${n.air.toFixed(1)} s` }), el('td', { text: n.kind === 'crashed' ? (n.wide ? 'Wide' : 'Crash') : n.clean ? 'Clean' : 'Rough' }), el('td', { text: String(n.points) })),
          ),
        ),
      ),
    );
  const sheets: readonly (readonly [string, readonly JumpNote[]])[] = duel ? [[me?.name ?? '', notes], [duel.name, duel.notes]] : [['Every jump', notes]];
  root.append(
    el(
      'div',
      { class: 'page page-results' },
      el('header', { class: 'page-head' }, el('h2', { text: 'Freestyle' }), el('span', { class: 'foot-note', text: duel ? 'Two friends' : level.name })),
      el(
        'div',
        { class: 'page-body', attrs: { 'data-scroll': '' } },
        el('p', { class: 'headline', text: duel ? duelVerdict(score, duel.score, me?.name ?? '', duel.name) : verdict(place, notes) }),
        el(
          'div',
          { class: 'columns' },
          el(
            'section',
            { class: 'pay' },
            el('h3', { text: 'The evening' }),
            el(
              'table',
              { class: 'sheet' },
              heads('', 'Driver', 'Car', 'Points'),
              el('tbody', {}, ...list.map((r, i) => el('tr', { class: 'me' in r ? 'is-me' : '' }, el('td', { text: String(i + 1) }), el('td', { class: 'grow', text: r.name }), el('td', { text: r.carId ? carById(r.carId).name : '' }), el('td', { text: String(r.score) })))),
            ),
            ...(duel
              ? [el('p', { class: 'field-note', text: 'Between the two of you: nothing goes into the book, and nothing is paid.' })]
              : [
            el('p', { class: 'field-note', text: record ? 'Your best run so far.' : `Your best run is ${best}.` }),
            el('h3', { text: 'Credits' }),
            el(
              'ul',
              {},
              ...earned.map((i) => el('li', {}, el('span', { text: i.label }), el('b', { text: `+${i.amount}` }))),
              el('li', { class: 'pay-total' }, el('span', { text: `Earned. Balance ${ctx.services.get(ProgressionService).credits}` }), el('b', { text: `+${earned.reduce((sum, i) => sum + i.amount, 0)}` })),
            ),
              ]),
          ),
          ...sheets.flatMap(([title, jumps]) => (jumps.length > 0 ? [jumpSheet(title, jumps)] : [])),
        ),
      ),
      el(
        'footer',
        { class: 'page-foot' },
        button('Menu', 'menu', () => flow.leaveTo('menu')),
        ctx.services.get(ReplayService).available && button('Replay', 'replay', () => ctx.nav.go('replay', { from: 'judges' })),
        button('Change something', 'setup', () => flow.leaveTo('freestyle')),
        again,
      ),
    ),
  );
  env.input.focus();
  return { back: null };
};
