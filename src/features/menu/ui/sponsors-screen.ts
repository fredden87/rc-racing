import { el, ordinal } from '@/shared';
import { RankingService } from '@/features/progression';
import type { Deal, Offer } from '@/features/sponsors';
import { LEVELS, RACES, SponsorService } from '@/features/sponsors';
import type { ScreenBuilder } from './env';
import { redraw } from './env';
import { nameplate } from './nameplate';

const FIELD: Readonly<Record<string, string>> = { easy: 'Any field', medium: 'Medium field or hard', hard: 'Hard field' };
const sentence = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** The firms round the track: one deal at a time, for a few good mains. */
export const sponsorsScreen: ScreenBuilder = (env, root, params) => {
  const { ctx, kit } = env;
  const sponsors = ctx.services.get(SponsorService);
  const back = (): void => ctx.nav.go(params['from'] === 'records' ? 'records' : 'menu');
  const row = (label: string, value: string): Node[] => [el('dt', { text: label }), el('dd', { text: value })];

  const running = (deal: Deal, offer: Offer | undefined): HTMLElement => {
    const { firm, raced, good, level, rival } = deal;
    const left = RACES - raced;
    return el(
      'section',
      { class: 'deal' },
      el(
        'div',
        {},
        nameplate(firm.id),
        el('p', { class: 'headline', text: firm.task(rival) }),
        el('p', { class: 'blurb', text: `Counts: ${firm.scope}. ${FIELD[LEVELS[level]?.field ?? 'easy']}, four cars or more, in a car of your own. ${offer?.pay ?? 0} credits each time, ${offer?.bonus ?? 0} more when the deal is met.` }),
        el(
          'div',
          { class: 'deal-count', attrs: { role: 'img', 'aria-label': `${good} good mains out of ${raced}` } },
          ...Array.from({ length: RACES }, (_, i) => el('i', { class: i < good ? 'is-good' : i < raced ? 'is-missed' : '' })),
        ),
        el('p', { class: 'field-note', text: `${good} of ${firm.need} good mains, ${left} ${left === 1 ? 'main' : 'mains'} to go. Your car wears their stickers.` }),
      ),
      kit.button(
        'End the deal',
        () => {
          sponsors.leave();
          redraw(env, root, render);
        },
        { key: 'leave' },
      ),
    );
  };

  const card = ({ firm, level, pay, bonus, task, met, open }: Offer): HTMLElement => {
    const { deal } = sponsors;
    const label = open ? 'Sign' : `From ${ordinal(firm.rank)} in the club`;
    return el(
      'li',
      {},
      nameplate(firm.id),
      el('p', { class: 'blurb', text: firm.pitch }),
      el(
        'dl',
        { class: 'facts' },
        ...row('Wanted', task),
        ...row('Counts', sentence(firm.scope)),
        ...row('Deal', `${firm.need} good ones out of ${RACES}`),
        ...row('Field', FIELD[LEVELS[level]?.field ?? 'easy'] ?? ''),
        ...row('Pays', `${pay} each, ${bonus} when met`),
        ...(met > 0 ? row('So far', `${met} ${met === 1 ? 'deal' : 'deals'} met`) : []),
      ),
      kit.button(
        label,
        () => {
          sponsors.sign(firm.id);
          redraw(env, root, render);
        },
        { key: `sign:${firm.id}`, disabled: deal !== null || !open, label: `${label}, ${firm.id}` },
      ),
    );
  };

  const render = (): Node[] => {
    const { deal, offers } = sponsors;
    const place = ctx.services.get(RankingService).table.findIndex((r) => r.isPlayer) + 1;
    return [
      el(
        'div',
        { class: 'page' },
        el(
          'header',
          { class: 'page-head' },
          kit.button('Back', back, { class: 'btn-quiet', key: 'back', sound: 'back' }),
          el('h2', { text: 'Sponsors' }),
          el('span', { class: 'foot-note is-end', text: `You are ${ordinal(place)} in the club` }),
        ),
        el(
          'div',
          { class: 'page-body', attrs: { 'data-scroll': '' } },
          deal
            ? running(deal, offers.find((o) => o.firm.id === deal.firm.id))
            : el('p', { class: 'blurb', text: `One deal at a time. It runs for ${RACES} mains of the kind the firm cares about, in quick races, championships and lower mains. Other races do not count against you, and a deal that fails costs nothing.` }),
          el('ul', { class: 'firms' }, ...offers.filter((o) => o.firm !== deal?.firm).map(card)),
        ),
      ),
    ];
  };

  redraw(env, root, render);
  return { back };
};
