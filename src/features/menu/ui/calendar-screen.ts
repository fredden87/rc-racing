import { el } from '@/shared';
import type { Difficulty } from '@/features/ai-drivers';
import type { OwnRound, OwnSeries, Scoring } from '@/features/championship';
import { ChampionshipService, heldRounds, OWN_MINUTES, OWN_ROUNDS, OWN_SERIES, roundAt } from '@/features/championship';
import type { Weather } from '@/features/surfaces';
import type { TimeOfDay } from '@/features/tracks';
import { baseOf, layoutOf, ownTracks, trackById, TRACKS, weathersOf } from '@/features/tracks';
import { weatherOptions } from '../event';
import type { ScreenBuilder } from './env';
import { redraw } from './env';
import { planSoon } from './plan';

const TIMES: readonly TimeOfDay[] = ['morning', 'noon', 'dusk', 'night'];
const FIELDS: readonly { readonly value: Difficulty; readonly label: string }[] = [
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
];
const SCORINGS: readonly { readonly value: Scoring; readonly label: string }[] = [
  { value: 'points', label: 'One main' },
  { value: 'legs', label: 'Three legs' },
];
const SCORING_NOTES: Record<Scoring, string> = {
  points: '10, 8, 6, 5, 4 and 3 points, and one more for the fastest lap.',
  legs: 'Three A main legs a round. The best two count, and the lowest total wins.',
};
const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Where the player puts a series of their own together. */
export const calendarScreen: ScreenBuilder = (env, root) => {
  const { ctx, kit, flow } = env;
  const series = ctx.services.get(ChampionshipService);
  const back = (): void => ctx.nav.go('championship');

  const render = (): Node[] => {
    const { plan } = series;
    // Rounds on layouts that are gone are left out; the next change forgets them.
    const rounds = heldRounds(plan.rounds);
    const set = (change: Partial<OwnSeries>): void => {
      series.setPlan({ ...plan, rounds, ...change });
      redraw(env, root, render);
    };
    const change = (i: number, next: OwnRound): void => set({ rounds: rounds.map((r, k) => (k === i ? next : r)) });
    const full = rounds.length >= OWN_ROUNDS.most;

    const tracks = el(
      'div',
      { class: 'track-list', attrs: { role: 'group', 'aria-label': 'Add a round', 'data-scroll': '' } },
      ...[...TRACKS, ...ownTracks()].map((t) => {
        const times = rounds.filter((r) => baseOf(r.trackId) === t.id).length;
        return kit.button(
          [el('b', { text: t.name }), el('small', { text: times === 0 ? 'Add a round here' : times === 1 ? 'On the calendar' : `On the calendar ${times} times` })],
          () => set({ rounds: [...rounds, roundAt(t, t.times[0])] }),
          { class: 'track-item', key: `add:${t.id}`, disabled: full },
        );
      }),
      kit.button([el('b', { text: 'Draw your own' }), el('small', { text: 'At the drawing board' })], () => flow.leaveTo('track-builder'), { class: 'track-item btn-quiet', key: 'draw' }),
    );

    const round = (r: OwnRound, i: number): HTMLElement => {
      const track = trackById(r.trackId);
      const at = (key: string): string => `${key}:${i}`;
      return el(
        'li',
        {},
        planSoon(track),
        el(
          'div',
          { class: 'calendar-head' },
          el('b', { text: `${i + 1}. ${track.name}` }),
          el(
            'div',
            { class: 'calendar-move' },
            kit.button('Earlier', () => set({ rounds: rounds.map((x, k) => (k === i - 1 ? r : k === i ? (rounds[i - 1] ?? x) : x)) }), {
              class: 'btn-quiet', key: at('up'), disabled: i === 0, label: `Hold round ${i + 1} earlier`,
            }),
            kit.button('Remove', () => set({ rounds: rounds.filter((_, k) => k !== i) }), { class: 'btn-quiet', key: at('remove'), sound: 'back', label: `Remove round ${i + 1}` }),
          ),
        ),
        el(
          'div',
          { class: 'calendar-day' },
          kit.segmented<TimeOfDay>(at('time'), TIMES.filter((t) => track.times.includes(t)).map((t) => ({ value: t, label: capital(t) })), r.time, (time) => change(i, { ...r, time })),
          track.shape === undefined && kit.button('Mirrored', () => change(i, { ...r, trackId: layoutOf(track, !track.mirrored).id }), { key: at('mirrored'), pressed: track.mirrored === true, label: `Round ${i + 1} mirrored` }),
          weathersOf(track).length > 1 &&
            kit.segmented<Weather>(at('weather'), weatherOptions(track), r.weather, (weather) => change(i, { ...r, weather })),
        ),
      );
    };

    const missing = OWN_ROUNDS.least - rounds.length;
    const start = kit.button(
      'Start series',
      () => {
        series.setPlan({ ...plan, rounds });
        series.begin(OWN_SERIES);
        ctx.nav.go('championship');
      },
      { class: 'btn-primary', key: 'start', disabled: missing > 0 },
    );
    start.dataset['main'] = '';

    return [
      el(
        'div',
        { class: 'page' },
        el('header', { class: 'page-head' }, kit.button('Back', back, { class: 'btn-quiet', key: 'back', sound: 'back' }), el('h2', { text: 'Your own series' })),
        el(
          'div',
          { class: 'page-body setup-body', attrs: { 'data-scroll': '' } },
          tracks,
          el(
            'section',
            { class: 'setup-preview calendar' },
            el('div', { class: 'field-label', text: `Calendar, ${rounds.length} of at most ${OWN_ROUNDS.most} rounds` }),
            rounds.length === 0 ? el('p', { class: 'field-note', text: 'Pick a track to add the first round.' }) : el('ol', { class: 'rounds' }, ...rounds.map(round)),
          ),
          el(
            'section',
            { class: 'setup-options' },
            kit.field('Length of a main', kit.segmented<number>('minutes', OWN_MINUTES.map((m) => ({ value: m, label: `${m} min` })), plan.minutes, (minutes) => set({ minutes }))),
            kit.field('Field', kit.segmented<Difficulty>('field', FIELDS, plan.difficulty, (difficulty) => set({ difficulty })), 'The same five rivals in every round.'),
            kit.field('A round is', kit.segmented<Scoring>('scoring', SCORINGS, plan.scoring, (scoring) => set({ scoring })), SCORING_NOTES[plan.scoring]),
            el('p', { class: 'field-note', text: 'The club puts up no prize for a series of your own. Every main pays what a race pays.' }),
          ),
        ),
        el(
          'footer',
          { class: 'page-foot' },
          el('span', {
            class: 'foot-note',
            text: missing > 0 ? `Add ${missing === 1 ? 'one more round' : `${missing} rounds`} to start.` : full ? 'The calendar is full.' : 'Each round starts with a heat for the grid.',
          }),
          start,
        ),
      ),
    ];
  };

  redraw(env, root, render);
  return { back };
};
