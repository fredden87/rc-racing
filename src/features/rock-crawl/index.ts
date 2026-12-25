import type { Slice } from '@/shared';
import { defineService } from '@/shared';
import type { LineItem } from '@/features/progression';
import { CreditsEarned, ProgressionService } from '@/features/progression';
import type { Session } from '@/features/race';
import { CrowdRoused, GatePassed, RaceControlService, SessionFinished, SessionLayers } from '@/features/race';
import { ReplayService } from '@/features/replay';
import { BOULDERS, createCrawlGates } from '@/features/tracks';
import { createCrawlBook } from './book';
import type { Score } from './card';
import { placeOf, purseFor } from './card';
import { createCrawlDisplay } from './ui/display';

export type { Line, Score } from './card';
export { FAULTS as FAULT_NAMES } from './ui/display';
export { cardOf, courseById, CRAWL_SECONDS, crawlRun, placeOf, purseFor } from './card';

/** The go that has just ended. */
export interface CrawlReport {
  readonly session: Session;
  readonly score: Score;
  readonly place: number;
  /** The best so far, on this course. */
  readonly record: boolean;
  readonly earned: readonly LineItem[];
}

export interface RockCrawl {
  readonly last: CrawlReport | null;
  best(courseId: string): Score | null;
}
export const RockCrawlService = defineService<RockCrawl>('rock-crawl');

/** Slow is fast: a boulder course, a crawler lent by the club, and a judge who writes down every mistake. */
export const rockCrawlSlice: Slice = {
  id: 'rock-crawl',
  register: (ctx) => {
    const race = ctx.services.get(RaceControlService);
    const club = ctx.services.get(ProgressionService);
    const book = createCrawlBook();
    let last: CrawlReport | null = null;
    ctx.saves.add({ id: 'rock-crawl', version: 1, dump: book.dump, load: book.load, reset: book.reset });
    ctx.services.provide(RockCrawlService, {
      get last() {
        return last;
      },
      best: book.best,
    });

    const settle = (session: Session): void => {
      const { crawl, player } = session;
      if (!crawl || !player) return;
      const { id } = session.track.def;
      const score: Score = { points: crawl.points, time: player.finishTime };
      const place = placeOf(id, score);
      const before = book.best(id);
      const earned: LineItem[] = [];
      const deaf = ctx.bus.on(CreditsEarned, ({ items }) => earned.push(...items));
      const prize = purseFor(id, place) - (before ? purseFor(id, placeOf(id, before)) : 0);
      const record = book.note(id, score);
      if (prize > 0) club.award(prize, `Rock crawl, ${session.track.def.name}`);
      if (player.finished && crawl.points === 0) club.honour('sure-footed');
      if (BOULDERS.every((d) => book.best(d.id)?.time !== null && book.best(d.id) !== null)) club.honour('all-rocks');
      deaf();
      last = { session, score, place, record, earned };
      ctx.requestSave();
    };

    ctx.services.get(SessionLayers).add({
      id: 'rock-crawl',
      order: 44,
      create: (session, stage) => {
        const { crawl } = session;
        if (!crawl) return null;
        const gates = createCrawlGates(session.track, stage);
        const replay = ctx.services.get(ReplayService);
        const display = createCrawlDisplay(session, crawl, BOULDERS.every((d) => book.best(d.id) === null) ? 'Drive between the two posts of every gate, without touching them. The arrow hangs over the next one.' : '');
        const offs = [
          ctx.bus.on(SessionFinished, (e) => {
            if (e.session === session) settle(session);
          }),
          ctx.bus.on(GatePassed, (e) => {
            if (e.session === session) ctx.bus.emit(CrowdRoused, { session, strength: e.gate === crawl.gates ? 1 : 0.2 });
          }),
        ];
        return {
          update: () => {
            const now = session.time - (replay.ago ?? 0);
            gates.update(
              crawl.cleared.filter((t) => t <= now).length,
              crawl.markers.map((m) => (m.hitAt !== null && m.hitAt <= now ? { away: m.away, since: now - m.hitAt } : null)),
              now,
            );
            display.update(ctx.nav.current === 'race' && !race.paused);
          },
          dispose: () => {
            for (const off of offs) off();
            gates.dispose();
            display.dispose();
          },
        };
      },
    });
  },
};
