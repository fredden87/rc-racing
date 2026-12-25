import type { Slice } from '@/shared';
import { defineService } from '@/shared';
import type { LineItem } from '@/features/progression';
import { CreditsEarned, ProgressionService } from '@/features/progression';
import type { EntryConfig, Session, SessionConfig } from '@/features/race';
import { RaceControlService, SessionFinished, SessionLayers } from '@/features/race';
import { ReplayService } from '@/features/replay';
import type { TimeOfDay } from '@/features/tracks';
import { createStripLights } from '@/features/tracks';
import type { BestPass } from './book';
import { createDragBook } from './book';
import type { Duel, Evening } from './evening';
import { afterPass, COMPANY, nextPass, openEvening, passOf, purseOf } from './evening';
import { createStripDisplay, lampsOf } from './ui/display';

export type { BestPass } from './book';
export type { Company, Duel, Evening } from './evening';
export { COMPANY, nextRival, ROUNDS } from './evening';

/** How the last pass went. */
export interface PassReport {
  readonly session: Session;
  readonly duel: Duel;
  /** The lane of the player who owns the save file. */
  readonly lane: 0 | 1;
  /** Null between two friends, whose passes are for nobody else. */
  readonly evening: Evening | null;
  readonly record: boolean;
  readonly earned: readonly LineItem[];
}

export interface DragNight {
  readonly last: PassReport | null;
  /** The evening under way, null when none is, or when it is over. */
  readonly evening: Evening | null;
  /** Who would come tonight, from 0. The best company open to the player. */
  readonly level: number;
  readonly won: readonly number[];
  readonly reaction: number | null;
  readonly best: Readonly<Partial<Record<'electric' | 'nitro', BestPass>>>;
  /** Draws eight drivers. */
  open(player: EntryConfig, company: number, time: TimeOfDay, seed: number): Evening;
  /** The player's next pass of the evening under way. The car may be another than in the round before. */
  next(player: EntryConfig, assists: SessionConfig['assists']): SessionConfig | null;
  /** One pass between two friends. */
  duel(entries: readonly EntryConfig[], time: TimeOfDay, assists: SessionConfig['assists'], seed: number): SessionConfig;
}
export const DragNightService = defineService<DragNight>('drag-night');

/** Within so many seconds of the green light a badge is due. */
const QUICK = 0.03;

/** Eight drivers, one strip, and whoever loses goes home. */
export const dragNightSlice: Slice = {
  id: 'drag-night',
  register: (ctx) => {
    const race = ctx.services.get(RaceControlService);
    const club = ctx.services.get(ProgressionService);
    const book = createDragBook();
    let evening: Evening | null = null;
    let last: PassReport | null = null;
    ctx.saves.add({ id: 'drag-night', version: 1, dump: book.dump, load: book.load, reset: book.reset });
    const level = (): number => Math.min(COMPANY.length - 1, book.won.findLastIndex((n) => n > 0) + 1);
    ctx.services.provide(DragNightService, {
      get last() {
        return last;
      },
      get evening() {
        return evening;
      },
      get level() {
        return level();
      },
      get won() {
        return book.won;
      },
      get reaction() {
        return book.reaction;
      },
      get best() {
        return book.best;
      },
      open: (player, company, time, seed) => {
        evening = openEvening(player, COMPANY[Math.min(company, level())] ?? COMPANY[0], time, seed);
        return evening;
      },
      next: (player, assists) => {
        if (!evening) return null;
        evening = { ...evening, drivers: evening.drivers.map((e) => (e.driver === 'player' ? player : e)) };
        return nextPass(evening, assists);
      },
      duel: (entries, time, assists, seed) => {
        evening = null;
        return passOf(entries, time, 'easy', assists, seed, 'Drag strip');
      },
    });

    const settle = (session: Session): void => {
      const me = session.player;
      const { drag } = session;
      if (!me || !drag) return;
      const lane = me.index === 0 ? 0 : 1;
      const slip = drag.lanes[lane];
      if (session.guest || !evening) {
        const [a, b] = session.config.entries;
        if (a && b) last = { session, duel: { entries: [a, b], slips: [{ ...drag.lanes[0] }, { ...drag.lanes[1] }], winner: session.results()[0]?.index === 0 ? 0 : 1 }, lane, evening: null, record: false, earned: [] };
        return;
      }
      const earned: LineItem[] = [];
      const deaf = ctx.bus.on(CreditsEarned, ({ items }) => earned.push(...items));
      const after = afterPass(evening, session);
      let record = false;
      if (slip.foul === null && slip.reaction !== null && slip.elapsed !== null && slip.speed !== null) {
        record = book.pass(me.entry.power, slip.reaction, { time: slip.elapsed, speed: slip.speed, carId: me.entry.carId });
        if (slip.reaction <= QUICK) club.honour('quick-thumb');
      }
      const company = COMPANY.indexOf(after.company);
      if (after.ended === 'won') {
        book.win(company);
        if (company === COMPANY.length - 1) club.honour('strip');
      }
      const prize = purseOf(after);
      if (prize > 0) club.award(prize, `Drag night, ${after.company.name.toLowerCase()}`);
      deaf();
      const duel = after.rounds.at(-1)?.find((d) => d.entries.some((e) => e.driver === 'player'));
      if (duel) last = { session, duel, lane, evening: after, record, earned };
      evening = after.ended ? null : after;
      ctx.requestSave();
    };

    ctx.services.get(SessionLayers).add({
      id: 'drag-night',
      order: 42,
      create: (session, stage) => {
        const { drag } = session;
        if (!drag) return null;
        const lights = createStripLights(session.track, stage);
        const replay = ctx.services.get(ReplayService);
        const learning = book.won.every((n) => n === 0);
        const display = createStripDisplay(session, drag, learning ? 'Full throttle on the last amber light. Leave before the green and the light turns red.' : '');
        const off = ctx.bus.on(SessionFinished, (e) => {
          if (e.session === session) settle(session);
        });
        const sign = (i: 0 | 1, clock: number) => {
          const lane = drag.lanes[i];
          const car = session.competitors[i];
          // In a replay the lamps and boards go back with the cars.
          const home = car?.finishTime !== null && car?.finishTime !== undefined && clock >= car.finishTime;
          const left = lane.reaction !== null && clock >= lane.green + lane.reaction;
          return {
            ...lampsOf(left ? lane : { ...lane, foul: null }, clock),
            time: home && lane.elapsed !== null ? lane.elapsed.toFixed(3) : '',
            speed: home && lane.speed !== null ? `${Math.round(lane.speed * 3.6)} km/h` : '',
            won: home && session.phase === 'finished' && car.place === 1,
          };
        };
        return {
          update: () => {
            const clock = drag.clock - (replay.ago ?? 0);
            lights.update([sign(0, clock), sign(1, clock)]);
            display.update(ctx.nav.current === 'race' && !race.paused);
          },
          dispose: () => {
            off();
            lights.dispose();
            display.dispose();
          },
        };
      },
    });
  },
};
