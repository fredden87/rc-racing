import { el, speedText } from '@/shared';
import { carById } from '@/features/cars';
import type { Duel, Evening, PassReport } from '@/features/drag-night';
import { COMPANY, DragNightService, nextRival, ROUNDS } from '@/features/drag-night';
import { GarageService } from '@/features/garage';
import { ProgressionService } from '@/features/progression';
import type { EntryConfig, Lane } from '@/features/race';
import { ReplayService } from '@/features/replay';
import { DRAG_STRIP } from '@/features/tracks';
import type { ScreenBuilder } from './env';
import { redraw } from './env';
import { guestFields } from './guest-fields';
import { drawPlan } from './plan';
import { TIME_NAMES, TIMES } from './times';

const RULES = [
  'Three amber lights come on half a second apart, then the green. Whoever leaves before the green gets the red light and is out.',
  'A thumb and a car need time as well: go on the last amber light, not on the green one.',
  'The slower car leaves first, by exactly what it needs more. Any two cars can meet, nitro or electric.',
  'Stay on your own side of the paint. First to the line wins, and whoever loses goes home.',
];

const seconds = (v: number | null): string => (v === null ? '-' : `${v < 0 ? '-' : ''}${Math.abs(v).toFixed(3)}`);
const speedOf = (v: number | null): string => (v === null ? '-' : speedText(v));
const carName = (e: EntryConfig): string => `${carById(e.carId).name}, ${e.power === 'nitro' ? 'nitro' : 'electric'}`;

/** Before a drag night: how it works, who comes, and what the player has done here. */
export const dragScreen: ScreenBuilder = (env, root, params) => {
  const { ctx, kit, flow } = env;
  const night = ctx.services.get(DragNightService);
  const back = (): void => ctx.nav.go(params['from'] === 'records' ? 'records' : 'menu');
  let company = night.level;
  const render = (): Node[] => {
    const ride = flow.ride();
    const car = carById(ride.carId);
    const wanted = env.choices().time;
    const time = DRAG_STRIP.times.includes(wanted) ? wanted : (DRAG_STRIP.times[0] ?? 'dusk');
    const alone = env.choices().guest === 'none';
    const tonight = COMPANY[company] ?? COMPANY[0];
    const above = COMPANY[night.level + 1];
    const fact = (label: string, value: string): Node[] => [el('dt', { text: label }), el('dd', { text: value })];
    const best = (['electric', 'nitro'] as const).flatMap((power) => {
      const pass = night.best[power];
      return pass ? fact(`Quickest, ${power}`, `${seconds(pass.time)} s, ${speedOf(pass.speed)} (${carById(pass.carId).name})`) : [];
    });
    const start = kit.button(alone ? 'To the start' : 'Stage both cars', () => flow.startDrag(time, env.choices(), company), { class: 'btn-primary', key: 'start' });
    start.dataset['main'] = '';
    return [
      el(
        'div',
        { class: 'page' },
        el(
          'header',
          { class: 'page-head' },
          kit.button('Back', back, { class: 'btn-quiet', key: 'back', sound: 'back' }),
          el('h2', { text: 'Drag night' }),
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
              drawPlan(DRAG_STRIP).node,
              el('p', { class: 'blurb', text: DRAG_STRIP.blurb }),
              el(
                'dl',
                { class: 'facts' },
                ...(alone ? [...fact('Drivers', 'Eight, three rounds'), ...fact('Prizes', `${[...tonight.purse].reverse().join(', ')} credits`)] : fact('Tonight against', 'Player 2')),
                ...(alone && above ? fact('Next', `Win here to meet the ${above.name.toLowerCase()}`) : []),
                ...fact('Best reaction', night.reaction === null ? 'None yet' : `${seconds(night.reaction)} s`),
                ...best,
              ),
            ),
            el(
              'section',
              { class: 'setup-options' },
              kit.field('How it works', el('ul', { class: 'rules' }, ...RULES.map((text) => el('li', { text })))),
              ...(alone && night.level > 0
                ? [
                    kit.field(
                      'Who comes tonight',
                      kit.segmented('company', COMPANY.slice(0, night.level + 1).map((c, i) => ({ value: String(i), label: c.name })), String(company), (v) => {
                        company = Number(v);
                        redraw(env, root, render);
                      }),
                    ),
                  ]
                : []),
              kit.field(
                'Time of day',
                kit.segmented('time', TIMES.filter((t) => DRAG_STRIP.times.includes(t)).map((t) => ({ value: t, label: TIME_NAMES[t] })), time, (v) => {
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
                ride.power === 'nitro' ? 'Half a second quicker, so it mostly leaves last and has to hunt the other down. Slow to answer the trigger.' : 'Answers the trigger at once and mostly leaves first, with the other car coming up from behind.',
              ),
              ...guestFields(env, car.id, 'Lent by the club. One pass against each other: no ladder, no prizes.', () => redraw(env, root, render)),
            ),
          ),
        ),
        el('footer', { class: 'page-foot' }, el('span', { class: 'foot-note', text: DRAG_STRIP.name }), kit.button('Garage', () => flow.leaveTo('garage'), { class: 'btn-quiet', key: 'garage' }), start),
      ),
    ];
  };
  redraw(env, root, render);
  return { back };
};

/** What decided a pass, from the player's side. */
export const passStory = (own: Lane, other: Lane, won: boolean): string => {
  if (own.foul === 'red') return `Red light: you left ${Math.abs(own.reaction ?? 0).toFixed(3)} s too soon`;
  if (own.foul === 'lane') return 'Over the paint: that pass is lost';
  if (other.foul) return won ? `The other car ${other.foul === 'red' ? 'left too soon' : 'crossed the paint'}: you are through` : 'Not your pass';
  if (own.elapsed === null || own.reaction === null) return own.reaction === null ? 'The light was green, and your car is still there' : 'The clock ran out before you were home';
  if (other.elapsed === null || other.reaction === null) return 'You had the strip to yourself';
  const margin = Math.abs(own.green + own.reaction + own.elapsed - (other.green + other.reaction + other.elapsed));
  const by = `by ${margin.toFixed(3)}\u00a0s`;
  const thumb = other.reaction - own.reaction;
  // Reaction counts for as much as the car: say which of the two made more of the gap.
  if (won) return thumb > margin / 2 ? `Won at the light, ${by}` : `Won on the way, ${by}`;
  return -thumb > margin / 2 ? `Lost at the light, ${by}. Go a little sooner` : `Lost on the way, ${by}. Full throttle, and keep it straight`;
};

const table = (heads: readonly string[], rows: readonly (readonly string[])[], mark: (row: number) => string): HTMLElement =>
  el(
    'table',
    { class: 'sheet' },
    el('thead', {}, el('tr', {}, ...heads.map((text, i) => el('th', { class: i === 0 ? 'grow' : '', text })))),
    el('tbody', {}, ...rows.map((cells, r) => el('tr', { class: mark(r) }, ...cells.map((text, i) => el('td', { class: i === 0 ? 'grow' : '', text }))))),
  );

/** The slip the timing prints after every pass. */
const slipSheet = ({ duel, lane }: PassReport): HTMLElement => {
  const [a, b] = duel.slips;
  const row = (label: string, of: (l: Lane) => string): string[] => [label, of(a), of(b)];
  return el(
    'section',
    {},
    el('h3', { text: 'Time slip' }),
    table(
      ['', ...duel.entries.map((e, i) => (i === lane && e.driver === 'player' && !duel.entries.some((o) => o.driver === 'guest') ? 'You' : e.name))],
      [
        ['Car', ...duel.entries.map(carName)],
        row('Leaves after', (l) => `${l.green.toFixed(3)} s`),
        row('Reaction', (l) => (l.foul === 'red' ? `${seconds(l.reaction)} red` : seconds(l.reaction))),
        row('First 6 feet', (l) => seconds(l.early)),
        row('Start to finish', (l) => seconds(l.elapsed)),
        row('Could have been', (l) => seconds(l.ideal)),
        row('Speed at the line', (l) => speedOf(l.speed)),
      ],
      () => '',
    ),
  );
};

const duelRow = (d: Duel): string[] => {
  const winner = d.entries[d.winner];
  const loser = d.entries[1 - d.winner];
  const slip = d.slips[1 - d.winner];
  return [`${winner?.driver === 'player' ? 'You' : (winner?.name ?? '')} beat ${loser?.driver === 'player' ? 'you' : (loser?.name ?? '')}`, slip?.foul === 'red' ? 'Red light' : slip?.foul === 'lane' ? 'Wrong lane' : seconds(d.slips[d.winner].elapsed)];
};

const ladderSheet = (evening: Evening): HTMLElement =>
  el(
    'section',
    {},
    ...[...evening.rounds.entries()].reverse().flatMap(([i, duels]) => [el('h3', { text: ROUNDS[i] ?? '' }), table(['Through', 'Time'], duels.map(duelRow), (r) => (duels[r]?.entries.some((e) => e.driver === 'player') ? 'is-me' : ''))]),
  );

/** After a pass: the slip, the ladder so far, and the way into the next round. */
export const slipScreen: ScreenBuilder = (env, root) => {
  const { ctx, kit, flow } = env;
  const { last } = ctx.services.get(DragNightService);
  if (!last) {
    queueMicrotask(() => {
      if (ctx.nav.current === 'slip') flow.leaveTo('menu');
    });
    return { back: null };
  }
  const { duel, lane, evening, record, earned, session } = last;
  const won = duel.winner === lane;
  const [own, other] = [duel.slips[lane], duel.slips[lane === 0 ? 1 : 0]];
  const round = (evening?.rounds.length ?? 1) - 1;
  const button = (label: string, key: string, act: () => void): HTMLElement => kit.button(label, act, { key });
  const rival = evening ? nextRival(evening) : null;
  const open = evening !== null && evening.ended === null;
  const main = open ? button(`To the ${ROUNDS[round + 1]?.toLowerCase() ?? 'next round'}`, 'again', () => flow.nextDrag()) : button(evening ? 'Another night' : 'Once more', 'again', () => flow.startDrag(session.config.time, env.choices(), evening ? COMPANY.indexOf(evening.company) : 0));
  main.classList.add('btn-primary');
  main.dataset['main'] = '';
  const name = (i: 0 | 1): string => duel.entries[i].name;
  const headline = !evening ? `${name(duel.winner)} wins` : evening.ended === 'won' ? 'The night is yours' : passStory(own, other, won);
  root.append(
    el(
      'div',
      { class: 'page page-results' },
      el('header', { class: 'page-head' }, el('h2', { text: evening ? (ROUNDS[round] ?? 'Drag night') : 'Drag strip' }), el('span', { class: 'foot-note', text: evening ? evening.company.name : 'Two friends' })),
      el(
        'div',
        { class: 'page-body', attrs: { 'data-scroll': '' } },
        el('p', { class: 'headline', text: headline }),
        el(
          'div',
          { class: 'columns' },
          el(
            'section',
            { class: 'pay' },
            ...slipSheet(last).childNodes,
            ...(evening?.ended === 'won' ? [el('p', { class: 'field-note', text: passStory(own, other, won) })] : []),
            ...(record ? [el('p', { class: 'field-note', text: 'Your quickest pass with this kind of power.' })] : []),
            ...(rival ? [el('p', { class: 'field-note', text: `Next: ${rival.name}, ${carName(rival)}. Another car from the garage is allowed.` })] : []),
            ...(evening
              ? earned.length > 0
                ? [
                    el('h3', { text: 'Credits' }),
                    el(
                      'ul',
                      {},
                      ...earned.map((i) => el('li', {}, el('span', { text: i.label }), el('b', { text: `+${i.amount}` }))),
                      el('li', { class: 'pay-total' }, el('span', { text: `Earned. Balance ${ctx.services.get(ProgressionService).credits}` }), el('b', { text: `+${earned.reduce((sum, i) => sum + i.amount, 0)}` })),
                    ),
                  ]
                : []
              : [el('p', { class: 'field-note', text: 'Between the two of you: nothing goes into the book, and nothing is paid.' })]),
          ),
          evening && ladderSheet(evening),
        ),
      ),
      el(
        'footer',
        { class: 'page-foot' },
        button('Menu', 'menu', () => flow.leaveTo('menu')),
        ctx.services.get(ReplayService).available && button('Replay', 'replay', () => ctx.nav.go('replay', { from: 'slip' })),
        !open && button('Change something', 'setup', () => flow.leaveTo('drag')),
        main,
      ),
    ),
  );
  env.input.focus();
  return { back: null };
};
