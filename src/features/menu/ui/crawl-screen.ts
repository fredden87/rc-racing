import { el, formatTime } from '@/shared';
import { CRAWLER } from '@/features/cars';
import { ProgressionService } from '@/features/progression';
import type { CrawlRun } from '@/features/race';
import { CRAWL_POINTS, driverName } from '@/features/race';
import { ReplayService } from '@/features/replay';
import type { Line, Score } from '@/features/rock-crawl';
import { cardOf, courseById, CRAWL_SECONDS, FAULT_NAMES, placeOf, purseFor, RockCrawlService } from '@/features/rock-crawl';
import { BOULDERS } from '@/features/tracks';
import type { ScreenBuilder } from './env';
import { redraw } from './env';
import { drawPlan } from './plan';
import { TIME_NAMES, TIMES } from './times';

const RULES = [
  'Through the gates in the order of their numbers, between the two posts. The fewest points win.',
  `Every time you reverse costs ${CRAWL_POINTS.reverse}, a post you touch ${CRAWL_POINTS.marker}, a rollover ${CRAWL_POINTS.rollover}.`,
  `Stuck? Calling a marshal puts you back at the last gate for ${CRAWL_POINTS.hand}. So does driving off the course. A gate not reached in ${CRAWL_SECONDS / 60} minutes costs ${CRAWL_POINTS.unreached}.`,
  'The trigger sets the speed. Put a wheel on the rock, not the belly, and keep it rolling.',
];

const timeOf = (time: number | null): string => (time === null ? 'Out of time' : formatTime(time, 1));

/** The club's card with the player's own line in its place. */
const cardSheet = (courseId: string, own: Score | null, me: string): HTMLElement => {
  const others = cardOf(courseId);
  const at = own ? placeOf(courseId, own) - 1 : others.length;
  const lines: (Line & { me?: boolean })[] = [...others.slice(0, at), ...(own ? [{ name: me, ...own, me: true }] : []), ...others.slice(at)];
  return el(
    'table',
    { class: 'sheet' },
    el('thead', {}, el('tr', {}, el('th', { text: '' }), el('th', { class: 'grow', text: 'Driver' }), el('th', { text: 'Points' }), el('th', { text: 'Time' }))),
    el('tbody', {}, ...lines.map((l, i) => el('tr', { class: l.me ? 'is-me' : '' }, el('td', { text: String(i + 1) }), el('td', { class: 'grow', text: l.name }), el('td', { text: String(l.points) }), el('td', { text: timeOf(l.time) })))),
  );
};

/** Before a go among the boulders: which course, how it is judged, and what the others have done there. */
export const crawlScreen: ScreenBuilder = (env, root, params) => {
  const { ctx, kit, flow } = env;
  const { best } = ctx.services.get(RockCrawlService);
  const back = (): void => ctx.nav.go(params['from'] === 'records' ? 'records' : 'menu');
  // The first course without a go of the player's, unless one is asked for.
  let id = params['course'] ?? BOULDERS.find((d) => best(d.id) === null)?.id ?? BOULDERS[0]?.id ?? '';
  const render = (): Node[] => {
    const course = courseById(id);
    const wanted = env.choices().time;
    const time = course.times.includes(wanted) ? wanted : (course.times[0] ?? 'noon');
    const fact = (label: string, value: string): Node[] => [el('dt', { text: label }), el('dd', { text: value })];
    const start = kit.button('To the first gate', () => flow.startCrawl(course, time), { class: 'btn-primary', key: 'start' });
    start.dataset['main'] = '';
    return [
      el(
        'div',
        { class: 'page' },
        el('header', { class: 'page-head' }, kit.button('Back', back, { class: 'btn-quiet', key: 'back', sound: 'back' }), el('h2', { text: 'Rock crawl' }), el('span', { class: 'tag tag-electric', text: `${CRAWLER.name} / ${CRAWLER.className}` })),
        el(
          'div',
          { class: 'page-body', attrs: { 'data-scroll': '' } },
          el(
            'div',
            { class: 'columns' },
            el(
              'section',
              { class: 'setup-preview' },
              drawPlan(course).node,
              el('p', { class: 'blurb', text: course.blurb }),
              el('dl', { class: 'facts' }, ...fact('Gates', String(course.crawl?.gates ?? 0)), ...fact('Car', 'Lent by the club'), ...fact('First three', `${[1, 2, 3].map((p) => purseFor(id, p)).join(', ')} credits, once`)),
            ),
            el(
              'section',
              { class: 'setup-options' },
              kit.field(
                'Course',
                kit.segmented('course', BOULDERS.map((d) => ({ value: d.id, label: d.name })), id, (v) => {
                  id = v;
                  redraw(env, root, render);
                }),
              ),
              kit.field('How it is judged', el('ul', { class: 'rules' }, ...RULES.map((text) => el('li', { text })))),
              kit.field(
                'Time of day',
                kit.segmented('time', TIMES.filter((t) => course.times.includes(t)).map((t) => ({ value: t, label: TIME_NAMES[t] })), time, (v) => {
                  env.choose({ time: v });
                  redraw(env, root, render);
                }),
              ),
              kit.field('The club’s card', cardSheet(id, best(id), driverName(ctx.settings))),
            ),
          ),
        ),
        el('footer', { class: 'page-foot' }, el('span', { class: 'foot-note', text: course.place }), start),
      ),
    ];
  };
  redraw(env, root, render);
  return { back };
};

/** What the points of a go say about it. */
export const crawlVerdict = (run: Pick<CrawlRun, 'points' | 'faults'>, finished: boolean, place: number): string => {
  const cost = (kind: string): number => run.faults.filter((f) => f.kind === kind).reduce((sum, f) => sum + f.points, 0);
  if (!finished) return 'The clock was quicker. Decide on a line before you drive it';
  if (run.points === 0) return 'Not a single point: clean from the first gate to the last';
  if (place === 1) return 'Nobody in the club has done it better';
  const worst = (['hand', 'boundary', 'marker', 'rollover', 'reverse'] as const).reduce((a, b) => (cost(b) > cost(a) ? b : a));
  return { hand: 'All the way round, with a helping hand', marker: 'The posts were in the way. Watch the rear wheels, they cut the corner', rollover: 'Over it went. Climb straight up, not across', reverse: 'Home. A better line would have saved you the reversing', boundary: 'The way round the rocks costs more than the way over them', unreached: '' }[worst];
};

/** After a go: every point, and the card of the course. */
export const crawlCardScreen: ScreenBuilder = (env, root) => {
  const { ctx, kit, flow } = env;
  const { last, best } = ctx.services.get(RockCrawlService);
  const run = last?.session.crawl;
  if (!last || !run) {
    queueMicrotask(() => {
      if (ctx.nav.current === 'crawl-card') flow.leaveTo('menu');
    });
    return { back: null };
  }
  const { session, score, place, record, earned } = last;
  const course = courseById(session.track.def.id);
  const next = BOULDERS[BOULDERS.indexOf(course) + 1];
  const button = (label: string, key: string, act: () => void): HTMLElement => kit.button(label, act, { key });
  const again = button('Another go', 'again', () => flow.startCrawl(course, session.config.time));
  again.classList.add('btn-primary');
  again.dataset['main'] = '';
  const kinds = [...new Set(run.faults.map((f) => f.kind))].map((kind) => ({ kind, list: run.faults.filter((f) => f.kind === kind) }));
  const mine = best(course.id);
  root.append(
    el(
      'div',
      { class: 'page page-results' },
      el('header', { class: 'page-head' }, el('h2', { text: course.name }), el('span', { class: 'foot-note', text: 'Rock crawl' })),
      el(
        'div',
        { class: 'page-body', attrs: { 'data-scroll': '' } },
        el('p', { class: 'headline', text: crawlVerdict(run, score.time !== null, place) }),
        el(
          'div',
          { class: 'columns' },
          el(
            'section',
            { class: 'pay' },
            el('h3', { text: 'What the judge wrote down' }),
            el(
              'table',
              { class: 'sheet' },
              el('thead', {}, el('tr', {}, el('th', { class: 'grow', text: `${run.cleared.length} of ${run.gates} gates, ${timeOf(score.time).toLowerCase()}` }), el('th', { text: 'Times' }), el('th', { text: 'Points' }))),
              el(
                'tbody',
                {},
                ...kinds.map(({ kind, list }) => el('tr', {}, el('td', { class: 'grow', text: FAULT_NAMES[kind] }), el('td', { text: String(list.length) }), el('td', { text: String(list.reduce((sum, f) => sum + f.points, 0)) }))),
                el('tr', { class: 'is-me' }, el('td', { class: 'grow', text: 'Total' }), el('td', { text: '' }), el('td', { text: String(run.points) })),
              ),
            ),
            el('p', { class: 'field-note', text: record ? 'Your best go on this course.' : `Your best here is ${mine?.points ?? 0} points, ${timeOf(mine?.time ?? null).toLowerCase()}.` }),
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
          el('section', {}, el('h3', { text: 'The club’s card' }), cardSheet(course.id, score, driverName(ctx.settings))),
        ),
      ),
      el(
        'footer',
        { class: 'page-foot' },
        button('Menu', 'menu', () => flow.leaveTo('menu')),
        ctx.services.get(ReplayService).available && button('Replay', 'replay', () => ctx.nav.go('replay', { from: 'crawl-card' })),
        next && score.time !== null && button(`On to ${next.name}`, 'next', () => flow.leaveTo('crawl', { course: next.id })),
        !(next && score.time !== null) && button('Another course', 'setup', () => flow.leaveTo('crawl', { course: course.id })),
        again,
      ),
    ),
  );
  env.input.focus();
  return { back: null };
};
