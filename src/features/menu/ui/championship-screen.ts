import { el, ordinal } from '@/shared';
import { carById } from '@/features/cars';
import type { ChampionshipDef, ChampionshipRound, ChampionshipState, Stage } from '@/features/championship';
import { ChampionshipService, mayEnter, OWN_SERIES, roundWeather } from '@/features/championship';
import type { RaceLimit } from '@/features/race';
import { bestTire, driverName } from '@/features/race';
import type { TireId } from '@/features/surfaces';
import { findTrack, trackById } from '@/features/tracks';
import { weatherName } from '../event';
import { GarageService } from '@/features/garage';
import { ownCars, owned } from './car-picker';
import type { ScreenBuilder } from './env';
import { planSoon } from './plan';
import { trophy } from './trophy';
import { swapTires, tireName } from './tyres';
import { redraw } from './env';

const trackName = (id: string): string => findTrack(id)?.name ?? 'A layout since removed';

/** The compound that is quickest at a round, so that the set can be bought in time. */
const tireFor = (round: ChampionshipRound, stage: Stage): TireId => bestTire(trackById(round.trackId), roundWeather(round, stage));

const conditions = (round: ChampionshipRound): string => (round.weather && round.weather !== 'dry' ? `${round.time}, ${weatherName(trackById(round.trackId), round.weather).toLowerCase()}` : round.time);

const limitText = (limit: RaceLimit): string => {
  if (limit.kind === 'laps') return `${limit.laps} laps`;
  if (limit.kind === 'open') return 'Open';
  const seconds = limit.seconds % 60;
  return seconds === 0 ? `${limit.seconds / 60} min` : `${Math.floor(limit.seconds / 60)}:${String(seconds).padStart(2, '0')}`;
};

/** What the next session of a running championship is called. */
const sessionName = (state: ChampionshipState): string => {
  const round = `Round ${state.round + 1}`;
  if (state.stage === 'qualifying') return `${round}: qualifying heat`;
  return state.def.scoring === 'legs' ? `${round}: A main, leg ${state.leg + 1} of 3` : `${round}: main`;
};

export const standingsTable = (state: ChampionshipState, me: string): HTMLElement =>
  el(
    'table',
    { class: 'sheet' },
    el(
      'thead',
      {},
      el(
        'tr',
        {},
        el('th', { text: 'Pos' }),
        el('th', { class: 'grow', text: 'Driver' }),
        el('th', { text: 'Wins' }),
        el('th', { text: state.def.scoring === 'legs' ? 'Points (low wins)' : 'Points' }),
      ),
    ),
    el(
      'tbody',
      {},
      ...state.standings.map((s, i) =>
        el(
          'tr',
          { class: s.isPlayer ? 'is-me' : '' },
          el('td', { text: String(i + 1) }),
          el('td', { class: 'grow', text: s.isPlayer ? me : s.name }),
          el('td', { text: String(s.wins) }),
          el('td', { text: String(s.points) }),
        ),
      ),
    ),
  );

/** A round of three legs under way: what each leg gave and what counts so far. */
export const legsTable = (state: ChampionshipState, me: string): HTMLElement =>
  el(
    'table',
    { class: 'sheet' },
    el(
      'thead',
      {},
      el(
        'tr',
        {},
        el('th', { text: 'Pos' }),
        el('th', { class: 'grow', text: 'Driver' }),
        ...[1, 2, 3].map((n) => el('th', { text: `Leg ${n}` })),
        el('th', { text: 'Best two' }),
      ),
    ),
    el(
      'tbody',
      {},
      ...state.legs.map((s, i) =>
        el(
          'tr',
          { class: s.isPlayer ? 'is-me' : '' },
          el('td', { text: String(i + 1) }),
          el('td', { class: 'grow', text: s.isPlayer ? me : s.name }),
          ...[0, 1, 2].map((n) => el('td', { text: String(s.places[n] ?? '-') })),
          el('td', { text: String(s.total) }),
        ),
      ),
    ),
  );

export const championshipScreen: ScreenBuilder = (env, root) => {
  const { ctx, kit, flow } = env;
  const series = ctx.services.get(ChampionshipService);
  const back = (): void => ctx.nav.go('menu');
  let confirming = false;
  const refresh = (): void => redraw(env, root, render);

  const prizes = (def: ChampionshipDef): string => (def.prizes.some((p) => p > 0) ? `Prizes ${def.prizes.join(' / ')} credits` : 'No prize overall, every main pays');

  const bestSoFar = (def: ChampionshipDef): HTMLElement | null => {
    const place = series.best(def.id);
    return place === null ? null : el('p', { class: 'series-best' }, trophy(place, 30), place === 1 ? 'Champion' : `Best so far: ${ordinal(place)} overall`);
  };

  /** Whoever comes with a car that may not enter changes to one that may. */
  const bringCar = (def: ChampionshipDef): void => {
    const may = owned(env, (id) => mayEnter(def, id));
    if (!may.some((c) => c.id === flow.ride().carId) && may[0]) ctx.services.get(GarageService).select(may[0].id);
  };
  const namesOf = (cars: readonly string[]): string => new Intl.ListFormat('en-GB', { type: 'disjunction' }).format(cars.map((id) => carById(id).name));

  const choose = (): Node[] => [
    el(
      'div',
      { class: 'series-list' },
      ...series.defs.map((def, i) => {
        const start =
          owned(env, (id) => mayEnter(def, id)).length > 0
            ? kit.button(
                'Start series',
                () => {
                  bringCar(def);
                  series.begin(def.id);
                  refresh();
                },
                { class: 'btn-primary', key: `series:${def.id}` },
              )
            : kit.button('Find a car in the garage', () => flow.leaveTo('garage'), { key: `series:${def.id}` });
        if (i === 0) start.dataset['main'] = '';
        return el(
          'article',
          { class: 'series' },
          el(
            'div',
            {},
            el('h3', { text: def.name }),
            bestSoFar(def),
            el('p', { text: def.blurb }),
            el('p', {
              class: 'series-facts',
              text: `${def.rounds.length} rounds / ${def.difficulty} / ${def.scoring === 'legs' ? 'three A main legs, best two count' : 'points'}`,
            }),
            def.cars && el('p', { class: 'series-facts', text: `Only for ${namesOf(def.cars)}` }),
            el('p', { class: 'series-facts', text: prizes(def) }),
            start,
          ),
          el(
            'ol',
            { class: 'series-rounds' },
            ...def.rounds.map((r) =>
              el('li', {}, planSoon(trackById(r.trackId)), el('b', { text: trackName(r.trackId) }), el('span', { text: `${limitText(r.limit)}, ${conditions(r)}` })),
            ),
          ),
        );
      }),
    ),
  ];

  /** The way to a calendar of one's own, below the club's series. */
  const ownFoot = (): HTMLElement =>
    el(
      'footer',
      { class: 'page-foot' },
      el('span', { class: 'foot-note', text: 'Or race any tracks in any order, your own layouts too.' }),
      kit.button('Your own series', () => ctx.nav.go('calendar'), { key: 'calendar' }),
    );

  /** The page of a running series, and the bar below it that is always in reach. */
  const running = (state: ChampionshipState): { body: Node[]; foot: HTMLElement } => {
    const { def } = state;
    const over = state.round >= def.rounds.length;
    const place = state.standings.findIndex((s) => s.isPlayer) + 1;
    const rounds = el(
      'ol',
      { class: 'rounds' },
      ...def.rounds.map((r, i) =>
        el(
          'li',
          { class: i < state.round ? 'is-done' : i === state.round ? 'is-next' : '' },
          findTrack(r.trackId) ? planSoon(trackById(r.trackId)) : el('figure', { class: 'plan' }),
          el('b', { text: trackName(r.trackId) }),
          el('span', { text: `heat ${limitText(r.qualifying)}, main ${limitText(r.limit)}, ${conditions(r)}.${findTrack(r.trackId) ? ` ${tireName(tireFor(r, i === state.round ? state.stage : 'main'))} tyres` : ''}` }),
          i === state.round && swapTires(env, tireFor(r, state.stage), refresh),
        ),
      ),
    );
    // The garage may have sent the player back with another car.
    if (!over) bringCar(def);
    const ride = flow.ride();
    const cars = over ? null : ownCars(env, refresh, (id) => mayEnter(def, id));
    let next: HTMLElement;
    if (over) {
      next = kit.button(
        'Close the series',
        () => {
          series.abandon();
          refresh();
        },
        { class: 'btn-primary', key: 'next' },
      );
    } else next = kit.button(sessionName(state), () => flow.startChampionship(), { class: 'btn-primary', key: 'next' });
    next.dataset['main'] = '';

    // The next step up: the first series after this one that has not been won.
    const further = def.id !== OWN_SERIES && series.defs.slice(series.defs.indexOf(def) + 1).find((d) => series.best(d.id) !== 1);
    const finale =
      over &&
      el(
        'div',
        { class: 'finale' },
        trophy(place, 120),
        el(
          'div',
          {},
          el('p', { class: 'finale-series', text: def.name }),
          el('p', { class: 'headline', text: place === 1 ? 'You are the champion' : `${ordinal(place)} overall` }),
          el('p', {
            class: 'field-note',
            text: [
              def.id === OWN_SERIES ? 'Run by your own calendar.' : def.prizes[place - 1] ? `Prize: ${def.prizes[place - 1]} credits.` : 'The first three take a cup and a prize home.',
              place <= 3 ? further && `Next step up: ${further.name}, ${further.difficulty}.` : 'The series is open to you again at any time.',
            ]
              .filter(Boolean)
              .join(' '),
          }),
        ),
      );
    const body = [
      finale || el('h3', { class: 'series-title', text: `${def.name}: ${sessionName(state)}` }),
      state.grid.length > 0 && el('p', { class: 'series-facts', text: `Grid for the main: ${state.grid.join(', ')}` }),
      el(
        'div',
        { class: 'columns' },
        el(
          'section',
          {},
          state.legs.length > 0 && el('h3', { text: 'This round, lowest leads' }),
          state.legs.length > 0 && legsTable(state, driverName(ctx.settings)),
          // Before the first round is over everybody has nothing.
          state.legs.length > 0 && state.round > 0 && el('h3', { text: 'Championship points' }),
          (state.legs.length === 0 || state.round > 0) && standingsTable(state, driverName(ctx.settings)),
          cars && kit.field('Your car', cars, def.cars ? `Open to ${namesOf(def.cars)}, all in one race.` : 'Your rivals race the same kind of car.'),
        ),
        rounds,
      ),
    ].filter((n) => n !== false);
    const ask = (on: boolean): void => {
      confirming = on;
      refresh();
    };
    const foot = (note: string, ...buttons: (HTMLElement | false)[]): HTMLElement =>
      el('footer', { class: 'page-foot' }, el('span', { class: 'foot-note', text: note }), ...buttons);
    if (confirming) {
      const abandon = (): void => {
        confirming = false;
        series.abandon();
        refresh();
      };
      const keep = kit.button('Keep racing', () => ask(false), { key: 'abandon-no', sound: 'back' });
      keep.dataset['main'] = '';
      return {
        body,
        foot: foot('Abandon the series? All points are lost.', kit.button('Yes, abandon', abandon, { class: 'btn-danger', key: 'abandon-yes' }), keep),
      };
    }
    return {
      body,
      foot: foot(
        over ? '' : `You drive the ${carById(ride.carId).name}, ${ride.power}. ${prizes(def)}.`,
        !over && kit.button('Abandon series', () => ask(true), { class: 'btn-quiet', key: 'abandon' }),
        !over && kit.button('Garage', () => flow.leaveTo('garage'), { key: 'garage' }),
        next,
      ),
    };
  };

  const render = (): Node[] => {
    const state = series.active;
    const { body, foot } = state ? running(state) : { body: choose(), foot: ownFoot() };
    return [
      el(
        'div',
        { class: 'page' },
        el(
          'header',
          { class: 'page-head' },
          kit.button('Back', back, { class: 'btn-quiet', key: 'back', sound: 'back' }),
          el('h2', { text: 'Championship' }),
        ),
        el('div', { class: 'page-body', attrs: { 'data-scroll': '' } }, ...body),
        foot,
      ),
    ];
  };

  refresh();
  return { back };
};
