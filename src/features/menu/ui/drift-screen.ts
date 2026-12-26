import { el } from '@/shared';
import { DRIFTER } from '@/features/cars';
import type { Line } from '@/features/drift-night';
import { DRIFT_CARD, DRIFT_LAPS, DriftNightService, markName, placeOf, purseFor, RIVALS, TWIN_LAPS } from '@/features/drift-night';
import { ProgressionService } from '@/features/progression';
import type { DriftLap } from '@/features/race';
import { DRIFT_POINTS, driverName, friendName } from '@/features/race';
import { ReplayService } from '@/features/replay';
import { DRIFT_COURSE } from '@/features/tracks';
import type { ScreenBuilder } from './env';
import { redraw } from './env';
import { GUEST_NOTE } from './guest-fields';
import { drawPlan } from './plan';
import { TIME_NAMES, TIMES } from './times';

const RULES = [
  `${DRIFT_LAPS} laps in a row, and the best one counts. Up to ${DRIFT_POINTS.line} points for the line, ${DRIFT_POINTS.angle} for the angle, ${DRIFT_POINTS.style} for the style.`,
  'Line: put the nose close to the posts and run the tail along the striped zones, and only while you drift.',
  'Angle: the further across the car stands in the bends, the better. Style: keep one drift going all the way round, and stay off the edge.',
  'A spin, or a marshal, and the lap is worth nothing.',
  'Hold the wheel over: it sets how far the tail hangs out. The gas sets how wide you run, so lift to turn in tighter.',
];

const TWIN_RULES = [
  `Two cars go round together for ${TWIN_LAPS} laps, then swap places and go again. Every lap counts, and the most points of both runs win.`,
  'In front you are judged as if you were alone: posts, zones, angle and style.',
  `Behind, up to ${DRIFT_POINTS.line} points are for staying close, and the marks do not matter. Leave a hand between the cars and drift when the other one does.`,
  'Do not pass, and do not hit: a knock costs the car behind. A spin, or a marshal, and the lap is worth nothing.',
];

/** The club's card with the player's own line in its place. */
const cardSheet = (own: number | null, me: string): HTMLElement => {
  const at = own === null ? DRIFT_CARD.length : placeOf(own) - 1;
  const lines: (Line & { me?: boolean })[] = [...DRIFT_CARD.slice(0, at), ...(own === null ? [] : [{ name: me, points: own, me: true }]), ...DRIFT_CARD.slice(at)];
  return el(
    'table',
    { class: 'sheet' },
    el('thead', {}, el('tr', {}, el('th', { text: '' }), el('th', { class: 'grow', text: 'Driver' }), el('th', { text: 'Points' }))),
    el('tbody', {}, ...lines.map((l, i) => el('tr', { class: l.me ? 'is-me' : '' }, el('td', { text: String(i + 1) }), el('td', { class: 'grow', text: l.name }), el('td', { text: String(l.points) })))),
  );
};

/** Before a run: the course, how it is judged, and what the others have. */
export const driftScreen: ScreenBuilder = (env, root, params) => {
  const { ctx, kit, flow } = env;
  const { best, beaten } = ctx.services.get(DriftNightService);
  let kind: 'solo' | 'twin' | 'friend' = params['kind'] === 'twin' || params['kind'] === 'friend' ? params['kind'] : 'solo';
  /** The next one to beat, or the best of them once all are beaten. */
  let rival = Math.min(beaten, RIVALS.length - 1);
  const back = (): void => ctx.nav.go(params['from'] === 'records' ? 'records' : 'menu');
  // It is called a night, so it is one until somebody wants it otherwise.
  let time = DRIFT_COURSE.times[0] ?? 'night';
  const render = (): Node[] => {
    const twin = kind !== 'solo';
    const fact = (label: string, value: string): Node[] => [el('dt', { text: label }), el('dd', { text: value })];
    const start = kit.button('To the start', () => (kind === 'solo' ? flow.startDrift(time) : flow.startTwin(kind === 'friend' ? kind : rival, time)), { class: 'btn-primary', key: 'start' });
    start.dataset['main'] = '';
    const other = RIVALS[rival];
    return [
      el(
        'div',
        { class: 'page' },
        el('header', { class: 'page-head' }, kit.button('Back', back, { class: 'btn-quiet', key: 'back', sound: 'back' }), el('h2', { text: 'Drift night' }), el('span', { class: 'tag tag-electric', text: `${DRIFTER.name} / ${DRIFTER.className}` })),
        el(
          'div',
          { class: 'page-body', attrs: { 'data-scroll': '' } },
          el(
            'div',
            { class: 'columns' },
            el(
              'section',
              { class: 'setup-preview' },
              drawPlan(DRIFT_COURSE).node,
              el('p', { class: 'blurb', text: DRIFT_COURSE.blurb }),
              el('dl', { class: 'facts' }, ...fact('Car', 'Lent by the club'), ...(kind === 'friend' ? fact('Tonight against', friendName(ctx.settings)) : kind === 'twin' ? [...fact('Beaten so far', `${beaten} of ${RIVALS.length}`), ...(other ? fact('Prize', rival < beaten ? 'Won already' : `${other.purse} credits`) : [])] : fact('First three', `${[1, 2, 3].map(purseFor).join(', ')} credits, once`))),
            ),
            el(
              'section',
              { class: 'setup-options' },
              kit.field(
                'Tonight',
                kit.segmented('kind', [{ value: 'solo' as const, label: 'Alone' }, { value: 'twin' as const, label: 'Twin battle' }, { value: 'friend' as const, label: 'Against a friend' }], kind, (v) => {
                  kind = v;
                  redraw(env, root, render);
                }),
                kind === 'friend' ? `${GUEST_NOTE} No prizes.` : undefined,
              ),
              ...(kind === 'twin'
                ? [
                    kit.field(
                      'Against',
                      // Whoever beats one gets to meet the next.
                      kit.segmented('rival', RIVALS.slice(0, beaten + 1).map((r, i) => ({ value: String(i), label: r.name })), String(rival), (v) => {
                        rival = Number(v);
                        redraw(env, root, render);
                      }),
                      `${other?.known ?? ''}.${beaten < RIVALS.length - 1 ? ` Beat ${RIVALS[beaten]?.name ?? ''} to meet ${RIVALS[beaten + 1]?.name ?? ''}.` : ''}`,
                    ),
                  ]
                : []),
              kit.field('How it is judged', el('ul', { class: 'rules' }, ...(twin ? TWIN_RULES : RULES).map((text) => el('li', { text })))),
              kit.field(
                'Time of day',
                kit.segmented('time', TIMES.filter((t) => DRIFT_COURSE.times.includes(t)).map((t) => ({ value: t, label: TIME_NAMES[t] })), time, (v) => {
                  time = v;
                  redraw(env, root, render);
                }),
              ),
              ...(twin ? [] : [kit.field('The club’s card', cardSheet(best, driverName(ctx.settings)))]),
            ),
          ),
        ),
        el('footer', { class: 'page-foot' }, el('span', { class: 'foot-note', text: DRIFT_COURSE.place }), start),
      ),
    ];
  };
  redraw(env, root, render);
  return { back };
};

/** What the best lap says about the driver, and where the next points are. */
export const driftVerdict = (laps: readonly DriftLap[], place: number): string => {
  if (laps.length === 0) return 'The clock was quicker than you';
  const top = laps.reduce((a, b) => (b.points > a.points ? b : a));
  if (top.points === 0) return laps.every((l) => l.spoiled) ? 'Every lap spoiled. Less gas, and the car stays with you' : 'Tidy driving. This is the one night nobody wants it';
  if (place === 1) return 'Nobody in the club goes round here better';
  const left = { line: (1 - top.line) * DRIFT_POINTS.line, angle: (1 - top.angle) * DRIFT_POINTS.angle, style: (1 - top.style) * DRIFT_POINTS.style };
  if (left.line >= left.angle && left.line >= left.style) return 'Closer to the posts and wider in the zones, there are the points';
  return left.angle >= left.style ? 'Keep the wheel over for longer, the judges want to see the side of the car' : 'One drift all the way round, without a break, looks better than three';
};

const percent = (share: number): string => `${Math.round(share * 100)}%`;

/** After a run: every lap, and the marks of the best one. */
export const driftCardScreen: ScreenBuilder = (env, root) => {
  const { ctx, kit, flow } = env;
  const { last, best } = ctx.services.get(DriftNightService);
  const run = last?.session.drift;
  if (!last || !run) {
    queueMicrotask(() => {
      if (ctx.nav.current === 'drift-card') flow.leaveTo('menu');
    });
    return { back: null };
  }
  const { session, points, place, record, earned } = last;
  const button = (label: string, key: string, act: () => void): HTMLElement => kit.button(label, act, { key });
  const again = button('Another run', 'again', () => flow.startDrift(session.config.time));
  again.classList.add('btn-primary');
  again.dataset['main'] = '';
  const top = run.laps.find((l) => l.points === points && !l.spoiled);
  const share = (value: number, of: number): string => String(Math.round(value * of));
  root.append(
    el(
      'div',
      { class: 'page page-results' },
      el('header', { class: 'page-head' }, el('h2', { text: DRIFT_COURSE.name }), el('span', { class: 'foot-note', text: 'Drift night' })),
      el(
        'div',
        { class: 'page-body', attrs: { 'data-scroll': '' } },
        el('p', { class: 'headline', text: driftVerdict(run.laps, place) }),
        el(
          'div',
          { class: 'columns' },
          el(
            'section',
            { class: 'pay' },
            el('h3', { text: 'What the judges gave' }),
            el(
              'table',
              { class: 'sheet' },
              el('thead', {}, el('tr', {}, el('th', { class: 'grow', text: 'Lap' }), el('th', { text: 'Line' }), el('th', { text: 'Angle' }), el('th', { text: 'Style' }), el('th', { text: 'Points' }))),
              el(
                'tbody',
                {},
                ...run.laps.map((l, i) =>
                  el(
                    'tr',
                    { class: l === top ? 'is-me' : '' },
                    el('td', { class: 'grow', text: l.spoiled ? `${i + 1}, ${l.spoiled === 'spin' ? 'spin' : 'marshal'}` : String(i + 1) }),
                    el('td', { text: share(l.line, DRIFT_POINTS.line) }),
                    el('td', { text: share(l.angle, DRIFT_POINTS.angle) }),
                    el('td', { text: share(l.style, DRIFT_POINTS.style) }),
                    el('td', { text: String(l.points) }),
                  ),
                ),
              ),
            ),
            el('p', { class: 'field-note', text: record ? 'Your best lap on this course.' : `Your best here is ${best ?? 0} points.` }),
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
          ),
          el(
            'section',
            {},
            ...(top ? [el('h3', { text: 'The line of your best lap' }), el('table', { class: 'sheet' }, el('tbody', {}, ...(session.track.marks ?? []).map((m, i) => el('tr', {}, el('td', { class: 'grow', text: `${markName(m, i)}, ${m.kind === 'clip' ? 'nose' : 'tail'}` }), el('td', { text: percent(top.marks[i] ?? 0) })))))] : []),
            el('h3', { text: 'The club’s card' }),
            cardSheet(points, driverName(ctx.settings)),
          ),
        ),
      ),
      el(
        'footer',
        { class: 'page-foot' },
        button('Menu', 'menu', () => flow.leaveTo('menu')),
        ctx.services.get(ReplayService).available && button('Replay', 'replay', () => ctx.nav.go('replay', { from: 'drift-card' })),
        button('How it is judged', 'setup', () => flow.leaveTo('drift')),
        again,
      ),
    ),
  );
  env.input.focus();
  return { back: null };
};
