import { el, ordinal } from '@/shared';
import type { Difficulty } from '@/features/ai-drivers';
import { carById } from '@/features/cars';
import { surfaceAt, surfaceIndex } from '@/features/surfaces';
import { expectedStops } from '@/features/race';
import { trackById } from '@/features/tracks';
import { clubNight, dayOf, lentRide, purse } from '../club-night';
import type { Choices } from '../event';
import { limitFor, planEvent, weatherName } from '../event';
import type { ScreenBuilder } from './env';
import { redraw } from './env';
import { drawPlan, planSoon } from './plan';
import { trophy } from './trophy';
import { tireName } from './tyres';

const FIELDS: readonly { readonly value: Difficulty; readonly label: string }[] = [
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
];
const DAY = 86_400_000;

/** Tonight's event of the club: nothing to set up but the field. */
export const clubScreen: ScreenBuilder = (env, root) => {
  const { ctx, kit, flow, club } = env;
  const back = (): void => ctx.nav.go('menu');

  const render = (): Node[] => {
    const today = dayOf(new Date());
    const night = clubNight(today);
    const track = trackById(night.trackId);
    const car = carById(night.carId);
    const { difficulty } = env.choices();
    const ride = lentRide(night, flow.ride().look.number);
    const plan = drawPlan(track);
    const choices: Choices = { ...env.choices(), trackId: night.trackId, time: night.time, weather: night.weather, length: night.length, format: night.format, opponents: 5, guest: 'none', openClass: night.format === 'handicap' };
    const limit = limitFor(track, choices);
    const length = limit.kind === 'laps' ? `${limit.laps} laps` : limit.kind === 'time' ? `${limit.seconds / 60} min` : '';
    const stops = expectedStops(ride, track, limit, difficulty, night.weather);
    const best = club.best(today);
    const row = (label: string, value: string): Node[] => [el('dt', { text: label }), el('dd', { text: value })];
    const start = kit.button(
      night.format === 'heat' ? 'Start the heat' : 'Start race',
      () =>
        flow.startEvent({
          ...planEvent('quick', choices, ride, flow.assists(), night.seed),
          club: night,
        }),
      { class: 'btn-primary', key: 'start' },
    );
    start.dataset['main'] = '';
    // A day number holds the player's own date, so it is read back without a time zone.
    const date = (day: number, options: Intl.DateTimeFormatOptions): string => new Date(day * DAY).toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' });
    const coming = Array.from({ length: 5 }, (_, i) => clubNight(today + 1 + i));
    return [
      el(
        'div',
        { class: 'page' },
        el(
          'header',
          { class: 'page-head' },
          kit.button('Back', back, { class: 'btn-quiet', key: 'back', sound: 'back' }),
          el('h2', { text: 'Club night' }),
          el('span', { class: `tag tag-${night.power}`, text: `${car.name} / ${night.power === 'nitro' ? 'Nitro' : 'Electric'}` }),
        ),
        el(
          'div',
          { class: 'page-body club-body', attrs: { 'data-scroll': '' } },
          el('section', { class: 'club-plan' }, plan.node, el('p', { class: 'blurb', text: track.blurb })),
          el(
            'section',
            {},
            el('p', { class: 'club-date', text: date(today, { weekday: 'long', day: 'numeric', month: 'long' }) }),
            el('p', { class: 'headline', text: night.name }),
            el('p', { class: 'blurb', text: night.note }),
            el(
              'dl',
              { class: 'facts' },
              ...row('Track', `${track.name}, ${surfaceAt(surfaceIndex(track.surface)).name.toLowerCase()}`),
              ...row('Race', [night.format === 'heat' && 'Heat and main', night.format === 'handicap' && 'Handicap', night.format === 'teams' && 'Teams of two', length, stops > 0 && `${stops === 1 ? 'a pit stop' : `${stops} pit stops`} to plan`].filter(Boolean).join(', ')),
              ...row('Conditions', `${night.time.charAt(0).toUpperCase()}${night.time.slice(1)}, ${weatherName(track, night.weather).toLowerCase()}`),
              ...row('Lent car', `${car.name} on ${tireName(ride.setup.tire).toLowerCase()} tyres`),
            ),
            kit.field('Field', kit.segmented<Difficulty>('field', FIELDS, difficulty, (value) => {
              env.choose({ difficulty: value });
              redraw(env, root, render);
            }), `Purse ${[1, 2, 3].map((p) => purse(p, difficulty)).join(' / ')} credits, ${purse(4, difficulty)} for anybody else who finishes. Paid once a night; a better result pays the difference.`),
            el(
              'div',
              { class: 'club-best' },
              best && trophy(best.place, 44),
              el(
                'p',
                {},
                el('b', { text: best ? `Tonight: ${ordinal(best.place)}, ${best.field} field` : 'Not raced yet tonight' }),
                el('small', { text: club.nights === 0 ? 'Everybody drives the same event today, and tomorrow brings another.' : `${club.nights} ${club.nights === 1 ? 'night' : 'nights'} raced, ${club.wins} won.` }),
              ),
            ),
          ),
          el(
            'section',
            { class: 'club-coming' },
            el('h3', { text: 'Coming up' }),
            el(
              'ol',
              { class: 'series-rounds' },
              ...coming.map((n, i) =>
                el(
                  'li',
                  {},
                  planSoon(trackById(n.trackId)),
                  el('b', { text: `${i === 0 ? 'Tomorrow' : date(n.day, { weekday: 'long' })}: ${n.name.toLowerCase()}` }),
                  el('span', { text: `${trackById(n.trackId).name}, ${carById(n.carId).name}, ${n.power}` }),
                ),
              ),
            ),
          ),
        ),
        el(
          'footer',
          { class: 'page-foot' },
          el('span', { class: 'foot-note', text: 'The car is lent by the club. Yours stays in the garage.' }),
          start,
        ),
      ),
    ];
  };

  redraw(env, root, render);
  return { back };
};
