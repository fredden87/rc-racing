import type { SliceContext } from '@/shared';
import { BRANDS, el } from '@/shared';
import type { Competitor, Session } from '@/features/race';
import type { Watch } from '@/features/sponsors';
import { drivenIn, SponsorService } from '@/features/sponsors';
import { text } from './text';

const WORDS: Readonly<Record<Watch['state'], string>> = { on: 'On course', off: 'Not yet', gone: 'Missed' };

/** What the sponsor wants from this race, and whether the driver is about to deliver. Null where there is nothing to deliver. */
export const createSponsorStrip = (ctx: SliceContext, session: Session, me: Competitor): { readonly node: HTMLElement; update(): void } | null => {
  const sponsors = ctx.services.get(SponsorService);
  const read = (): Watch | null => {
    const race = me === session.player ? drivenIn(session, session.results(), sponsors.deal?.firm.id) : null;
    return race && sponsors.watch(race);
  };
  const first = read();
  if (!first) return null;
  const brand = BRANDS.find((b) => b.id === first.brand);
  const state = text('');
  const node = el(
    'div',
    { class: 'hud-sponsor hud-box' },
    el('span', { class: 'hud-label', style: `color: ${brand?.ink}; background: ${brand?.back}`, text: brand?.short ?? '' }),
    el('span', { text: first.brief }),
    state.node,
  );
  return {
    node,
    update: () => {
      // Once the race is over the deal has moved on, and the result sheet tells.
      const now = session.phase === 'finished' ? null : read();
      if (!now) return;
      state.set(WORDS[now.state]);
      node.dataset['state'] = now.state;
    },
  };
};
