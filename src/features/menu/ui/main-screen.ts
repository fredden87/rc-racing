import { el, ordinal } from '@/shared';
import { carById } from '@/features/cars';
import { GarageService } from '@/features/garage';
import { ProgressionService, RankingService } from '@/features/progression';
import { SponsorService } from '@/features/sponsors';
import { clubNight, dayOf } from '../club-night';
import type { ScreenBuilder } from './env';
import { redraw } from './env';

export const mainScreen: ScreenBuilder = (env, root) => {
  const { ctx, kit, flow, club } = env;
  const garage = ctx.services.get(GarageService);
  const progression = ctx.services.get(ProgressionService);

  const ranking = ctx.services.get(RankingService);

  const entry = (label: string, note: string, go: () => void, main = false): HTMLElement => {
    const button = kit.button(
      [el('span', { class: 'menu-entry-name', text: label }), el('span', { class: 'menu-entry-note', text: note })],
      go,
      { class: 'menu-entry', key: label },
    );
    if (main) button.dataset['main'] = '';
    return button;
  };
  const group = (label: string, ...entries: HTMLElement[]): HTMLElement =>
    el('div', { class: 'menu-group', attrs: { role: 'group', 'aria-label': label } }, el('span', { class: 'menu-group-name', text: label }), ...entries);

  const render = (): Node[] => {
    const ride = flow.ride();
    const today = dayOf(new Date());
    const car = carById(ride.carId);
    const { deal } = ctx.services.get(SponsorService);
    return [
      el(
        'aside',
        { class: 'menu-side', attrs: { 'data-scroll': '' } },
        el(
          'header',
          { class: 'wordmark' },
          el('h1', { text: 'Tenths' }),
          el('p', {}, el('b', { text: '1/10' }), ' radio controlled racing'),
          kit.button('Settings', () => ctx.nav.go('settings'), { class: 'btn-quiet wordmark-settings', key: 'Settings' }),
        ),
        el(
          'div',
          { class: 'ride' },
          el('span', { class: 'ride-number', text: String(ride.look.number) }),
          el('span', { class: 'ride-name' }, el('b', { text: car.name }), el('small', { text: car.className })),
          el('span', { class: `tag tag-${ride.power}`, text: ride.power === 'nitro' ? 'Nitro' : 'Electric' }),
          el('span', { class: 'ride-credits' }, el('b', { text: progression.credits.toLocaleString('en-US') }), el('small', { text: 'credits' })),
        ),
        el(
          'nav',
          { class: 'menu-list', attrs: { 'aria-label': 'Main menu' } },
          entry('Quick race', 'Five rivals, your rules', () => ctx.nav.go('setup', { mode: 'quick' }), true),
          entry('Championship', 'Heats, mains, prizes', () => ctx.nav.go('championship')),
          entry('Club night', club.best(today) ? `Tonight: ${ordinal(club.best(today)?.place ?? 0)}` : `Tonight: ${clubNight(today).name.toLowerCase()}`, () => ctx.nav.go('club')),
          entry('Rally', 'Stages by the notes', () => ctx.nav.go('rally')),
          group(
            'At the track',
            entry('Time trial', 'Lap board and ghost', () => ctx.nav.go('setup', { mode: 'trial' })),
            entry('Free practice', 'No clock to fear', () => ctx.nav.go('setup', { mode: 'practice' })),
            entry('Freestyle', 'Flips in the jump yard', () => ctx.nav.go('freestyle')),
            entry('Drag night', 'Two lanes, one light', () => ctx.nav.go('drag')),
            entry('Drift night', 'Tail out for points', () => ctx.nav.go('drift')),
            entry('Rock crawl', 'Slow is fast', () => ctx.nav.go('crawl')),
            entry('Marshal duty', 'Help the beginners', () => ctx.nav.go('setup', { mode: 'duty' })),
            entry('Sponsors', deal ? `${deal.good} of ${deal.firm.need} good mains` : 'Race for a firm', () => ctx.nav.go('sponsors')),
          ),
          group(
            'In the clubhouse',
            entry('Garage', 'Cars, paint, setup', () => flow.leaveTo('garage')),
            entry('Drawing board', 'Your own track', () => flow.leaveTo('track-builder')),
            entry('Records', ranking.races > 0 ? `${ordinal(ranking.table.findIndex((r) => r.isPlayer) + 1)} in the club` : 'Your laps and cups', () => ctx.nav.go('records')),
            entry('How to drive', 'Short guided laps', () => flow.leaveTo('tutorial')),
          ),
        ),
      ),
    ];
  };

  redraw(env, root, render);
  const offs = [garage.onChange(() => redraw(env, root, render)), progression.onChange(() => redraw(env, root, render))];
  return {
    back: null,
    dispose: () => {
      for (const off of offs) off();
    },
  };
};
