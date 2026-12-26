import type { Slice } from '@/shared';
import { ProgressionService, RankingService } from '@/features/progression';
import { SessionFinished } from '@/features/race';
import { createSponsorBook } from './book';
import { SponsorService } from './types';

export type { Entered, Firm } from './firms';
export { LEVELS, RACES } from './firms';
export type { Deal, Offer, Outcome, Sponsors } from './types';
export { SponsorService } from './types';

export const sponsorsSlice: Slice = {
  id: 'sponsors',
  register: (ctx) => {
    const book = createSponsorBook({
      table: () => ctx.services.get(RankingService).table,
      pay: (credits, reason) => ctx.services.get(ProgressionService).award(credits, reason),
      changed: () => ctx.requestSave(),
      works: () => ctx.services.get(ProgressionService).honour('works'),
    });
    ctx.services.provide(SponsorService, book.service);
    ctx.saves.add(book.section);

    ctx.bus.on(SessionFinished, ({ session, results }) => {
      const { mode, start, trackId, time, difficulty, entries, duty } = session.config;
      const me = session.player;
      const main = me && !duty && start === 'grid' && (mode === 'quick' || mode === 'championship');
      // A car lent by the club carries the stickers of the club.
      const worn = me?.entry.look.sponsor;
      book.race(main && worn && worn === book.service.deal?.firm.id ? { trackId, time, difficulty, power: me.entry.power, cars: entries.length, results, grid: me.index + 1, marshals: me.resets } : null);
    });
  },
};
