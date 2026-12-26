import { distanceText, el, formatTime, ordinal } from '@/shared';
import { carById, CARS } from '@/features/cars';
import { ChampionshipService } from '@/features/championship';
import { GarageService } from '@/features/garage';
import { LogBookService } from '@/features/logbook';
import type { PowerType } from '@/features/powertrain';
import { driverName, DRIVERS, HABITS } from '@/features/race';
import { beaten, marksOf, nextMark, TimeTrialService } from '@/features/time-trial';
import type { Badge } from '@/features/progression';
import { BADGES, ProgressionService, RankingService } from '@/features/progression';
import type { TrackDef } from '@/features/tracks';
import { MIRRORED, ownTracks, TRACKS } from '@/features/tracks';
import type { ScreenBuilder } from './env';
import { redraw } from './env';
import { trophy } from './trophy';

const POWERS: readonly { id: PowerType; name: string }[] = [
  { id: 'electric', name: 'Electric' },
  { id: 'nitro', name: 'Nitro' },
];

/** Where a badge is won that no race is good for, and how to say so. */
const PLACES = {
  freestyle: 'Go to the jump yard',
  drag: 'Go to the drag strip',
  crawl: 'Go to the boulders',
  drift: 'Go to the drift course',
  rally: 'Go to the rallies',
  sponsors: 'Go to the sponsors',
} as const;

/** What there is to know about somebody before racing them. */
const habitOf = (name: string): string => {
  const driver = DRIVERS.find((d) => d.name === name);
  return driver ? HABITS[driver.habit] : '';
};

/** Everything the player has to their name: the lap boards of all tracks, the cups and the club's badges. A lap leads to its time trial. */
export const recordsScreen: ScreenBuilder = (env, root) => {
  const { ctx, kit, flow } = env;
  const trials = ctx.services.get(TimeTrialService);
  const garage = ctx.services.get(GarageService);
  const series = ctx.services.get(ChampionshipService);
  const ranking = ctx.services.get(RankingService);
  const club = ctx.services.get(ProgressionService);
  const back = (): void => ctx.nav.go('menu');

  const lap = (track: TrackDef, power: (typeof POWERS)[number]): HTMLElement => {
    const record = trials.record(track.id, power.id);
    const marks = marksOf(track.id, power.id);
    const got = beaten(marks, record?.time ?? null);
    const next = nextMark(marks, record?.time ?? null);
    const goal = next ? `Next ${formatTime(next.time)}${next.prize > 0 ? `, ${next.prize} credits` : ''}` : marks.length > 0 ? track.shape === undefined ? 'Track record is yours' : 'Quicker than the club' : '';
    return kit.button(
      [
        el('span', { class: 'record-power', text: power.name }),
        el('b', { text: formatTime(record?.time ?? null) }),
        el('span', { class: 'pips', attrs: { 'aria-hidden': 'true' } }, ...marks.map((_, i) => el('i', { class: i < got ? 'is-on' : '' }))),
        el('small', { text: record ? carById(record.carId).name : 'No time yet' }),
        goal !== '' && el('small', { class: 'record-goal', text: goal }),
      ].filter((n) => n instanceof Node),
      () => {
        env.choose({ trackId: track.id });
        garage.setPower(flow.ride().carId, power.id);
        ctx.nav.go('setup', { mode: 'trial', from: 'records' });
      },
      {
        class: `record ${next || marks.length === 0 ? '' : 'is-complete'}`,
        key: `record:${track.id}:${power.id}`,
        label: `${track.name}, ${power.name}: ${record ? formatTime(record.time) : 'no time yet'}, ${marks.length > 0 ? `${got} of ${marks.length} marks beaten. ${goal}. ` : ''}Drive a time trial`,
      },
    );
  };

  /** A badge leads to where it is won. */
  const badge = (b: Badge): HTMLElement => {
    const has = club.hasBadge(b.id);
    const at = b.at === undefined || b.at === 'duty' ? null : b.at;
    return kit.button(
      [
        el('span', { class: 'badge-pin', text: b.mark, attrs: { 'aria-hidden': 'true' } }),
        el('span', {}, el('b', { text: b.name }), el('small', { text: has ? b.how : `${b.how}: ${b.prize} credits` })),
      ],
      () => (at ? ctx.nav.go(at, { from: 'records' }) : ctx.nav.go('setup', { mode: b.at === 'duty' ? 'duty' : 'quick', from: 'records' })),
      { class: has ? 'badge is-won' : 'badge', key: `badge:${b.id}`, label: `${b.name}, ${has ? 'won' : `not won yet, ${b.prize} credits`}. ${b.how}. ${at ? PLACES[at] : b.at === 'duty' ? 'Go on marshal duty' : 'Set up a race'}` },
    );
  };

  const standings = (): HTMLElement =>
    el(
      'section',
      {},
      el('h3', { text: 'Club ranking' }),
      el(
        'table',
        { class: 'sheet ranking' },
        el('thead', {}, el('tr', {}, el('th', { text: 'Pos' }), el('th', { class: 'grow', text: 'Driver' }), el('th', { text: 'You beat' }), el('th', { text: 'Points' }))),
        el(
          'tbody',
          {},
          ...ranking.table.map((r, i) =>
            el(
              'tr',
              { class: r.isPlayer ? 'is-me' : '' },
              el('td', { text: String(i + 1) }),
              el('td', { class: 'grow' }, r.isPlayer ? driverName(ctx.settings) : r.name, el('small', { text: habitOf(r.name) })),
              el('td', { text: r.isPlayer || r.met === 0 ? '' : `${r.beaten} of ${r.met}` }),
              el('td', { text: String(r.points) }),
            ),
          ),
        ),
      ),
      el('p', { class: 'field-note', text: 'Every main counts. Finish ahead of somebody to take points from them: more from a stronger driver, and more in a harder field.' }),
    );

  /** What every car has done so far, those driven most on top. */
  const logBook = (): HTMLElement => {
    const log = ctx.services.get(LogBookService);
    const cars = CARS.map((car) => ({ name: car.name, log: log.of(car.id) })).filter((c) => c.log.laps > 0).sort((a, b) => b.log.metres - a.log.metres);
    const line = (name: string, l: typeof log.total, sum = false): HTMLElement =>
      el('tr', { class: sum ? 'is-sum' : '' }, el('td', { class: 'grow', text: name }), ...[l.laps, distanceText(l.metres), l.mains, l.wins, l.podiums].map((v) => el('td', { text: String(v) })), el('td', { class: 'optional', text: String(l.marshals) }));
    return el(
      'section',
      { class: 'log-book' },
      el('h3', { text: 'Log book' }),
      cars.length === 0
        ? el('p', { class: 'field-note', text: 'Every lap you finish is written down here, car by car.' })
        : el(
            'table',
            { class: 'sheet' },
            el('thead', {}, el('tr', {}, el('th', { class: 'grow', text: 'Car' }), ...['Laps', 'Driven', 'Mains', 'Won', 'Podiums'].map((text) => el('th', { text })), el('th', { class: 'optional', text: 'Marshal calls' }))),
            el('tbody', {}, ...cars.map((c) => line(c.name, c.log)), cars.length > 1 && line('All together', log.total, true)),
          ),
    );
  };

  const render = (): Node[] => {
    const boards = TRACKS.flatMap((t) => POWERS.map((p) => ({ marks: marksOf(t.id, p.id), time: trials.record(t.id, p.id)?.time ?? null })));
    const total = boards.reduce((sum, b) => sum + b.marks.length, 0);
    const got = boards.reduce((sum, b) => sum + beaten(b.marks, b.time), 0);
    const row = (track: TrackDef): HTMLElement =>
      el('div', { class: 'record-row' }, el('div', { class: 'record-track' }, el('b', { text: track.name }), el('small', { text: track.place })), ...POWERS.map((p) => lap(track, p)));
    const rows = TRACKS.map(row);
    const own = ownTracks();
    const mirrored = MIRRORED.filter((t) => POWERS.some((p) => trials.record(t.id, p.id)));
    const first = rows[0]?.querySelector('button');
    if (first) first.dataset['main'] = '';
    return [
      el(
        'div',
        { class: 'page' },
        el('header', { class: 'page-head' }, kit.button('Back', back, { class: 'btn-quiet', key: 'back', sound: 'back' }), el('h2', { text: 'Records' })),
        el(
          'div',
          { class: 'page-body records', attrs: { 'data-scroll': '' } },
          el('section', {}, el('h3', { text: `Lap boards: ${got} of ${total} marks beaten` }), ...rows, mirrored.length > 0 && el('h3', { text: 'Mirrored' }), ...mirrored.map(row), own.length > 0 && el('h3', { text: 'Your own layouts' }), ...own.map(row)),
          el(
            'div',
            {},
            standings(),
            el('h3', { text: 'Cups' }),
            ...series.defs.map((def) => {
              const place = series.best(def.id);
              return el(
                'div',
                { class: 'cup' },
                el('span', { class: 'cup-shelf' }, trophy(place, 44)),
                el('span', {}, el('b', { text: def.name }), el('small', { text: place === null ? 'Not finished yet' : place === 1 ? 'Champion' : `Best: ${ordinal(place)} overall` })),
              );
            }),
          ),
          logBook(),
          el(
            'section',
            { class: 'badges' },
            el('h3', { text: `Club badges: ${BADGES.filter((b) => club.hasBadge(b.id)).length} of ${BADGES.length}` }),
            el('div', { class: 'badge-list' }, ...BADGES.map(badge)),
          ),
        ),
      ),
    ];
  };

  redraw(env, root, render);
  return { back };
};
