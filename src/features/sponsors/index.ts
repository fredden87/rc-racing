import type { BrandId, Slice } from '@/shared';
import { ProgressionService, RankingService } from '@/features/progression';
import type { ResultRow, Session } from '@/features/race';
import { SessionFinished } from '@/features/race';
import type { Driven } from './firms';
import { createSponsorBook } from './book';
import { SponsorService } from './types';

export type { Entered, Firm } from './firms';
export { LEVELS, RACES } from './firms';
export type { Deal, Offer, Outcome, Sponsors, Watch } from './types';
export { SponsorService } from './types';

/** The race as the firm sees it. Null for one that is no main, or in a car without its sticker: one lent by the club wears those of the club. */
export const drivenIn = ({ config, player }: Pick<Session, 'config' | 'player'>, results: readonly ResultRow[], firm: BrandId | undefined): Driven | null => {
  const { mode, start, trackId, time, difficulty, entries, duty } = config;
  if (!player || !firm || duty || start !== 'grid' || (mode !== 'quick' && mode !== 'championship') || player.entry.look.sponsor !== firm) return null;
  return { trackId, time, difficulty, power: player.entry.power, cars: entries.length, results, grid: player.index + 1, marshals: player.resets };
};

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
      book.race(drivenIn(session, results, book.service.deal?.firm.id));
    });
  },
};
