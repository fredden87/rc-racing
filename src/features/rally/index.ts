import type { Slice } from '@/shared';
import { defineService, ordinal, wrap } from '@/shared';
import { Spoken } from '@/features/audio';
import type { LineItem } from '@/features/progression';
import { CreditsEarned, ProgressionService } from '@/features/progression';
import type { Competitor, EntryConfig, ResultRow, Session, SessionConfig } from '@/features/race';
import { CrowdRoused, GatePassed, RaceControlService, SessionFinished, SessionLayers } from '@/features/race';
import type { RallyBest } from './book';
import { createRallyBook } from './book';
import { createReader, paceNotes } from './notes';
import type { Rally, RallyDef } from './rally';
import { bookStage, createTimekeeper, openRally, othersOf, placeIn, stageConfig, standings } from './rally';
import { createNotesDisplay } from './ui/display';

export type { RallyBest } from './book';
export type { Rally, RallyDef, RallyStage } from './rally';
export { nextStage, placeIn, RALLIES, rallyById, standings } from './rally';

/** The stage that has just been driven, already booked. */
export interface StageReport {
  readonly session: Session;
  readonly rally: Rally;
  /** Quickest time for the whole rally so far. Only at its end. */
  readonly record: boolean;
  readonly earned: readonly LineItem[];
}

export interface Rallies {
  readonly last: StageReport | null;
  /** The rally under way, null when none is, or when it is over. */
  readonly rally: Rally | null;
  best(id: string): RallyBest | null;
  open(def: RallyDef, seed: number): Rally;
  /** The next stage of the rally under way. The car may have new tyres since the last one. */
  next(player: EntryConfig, assists: SessionConfig['assists']): SessionConfig | null;
}
export const RallyService = defineService<Rallies>('rally');

/** Steps of the simulation for the runs of the others in every picture: they are home in well under half a minute. */
const WORK = 80;

/** Stages against the clock on one ground after another, the times added up, and a friend on the stand who reads the notes. */
export const rallySlice: Slice = {
  id: 'rally',
  register: (ctx) => {
    const race = ctx.services.get(RaceControlService);
    const club = ctx.services.get(ProgressionService);
    const book = createRallyBook();
    let rally: Rally | null = null;
    let last: StageReport | null = null;
    ctx.saves.add({ id: 'rally', version: 1, dump: book.dump, load: book.load, reset: book.reset });
    ctx.services.provide(RallyService, {
      get last() {
        return last;
      },
      get rally() {
        return rally;
      },
      best: book.best,
      open: (def, seed) => (rally = openRally(def, seed)),
      next: (player, assists) => rally && stageConfig(rally, player, assists),
    });

    const settle = (session: Session, rows: readonly ResultRow[], me: Competitor, others: ReturnType<typeof createTimekeeper>): void => {
      if (!rally) return;
      const time = rows.find((r) => r.isPlayer)?.time;
      if (time === null || time === undefined) return;
      const after = bookStage(rally, [...others.times(), { name: me.entry.name, isPlayer: true, time }]);
      const place = placeIn(after);
      const stagePlace = 1 + (after.driven.at(-1) ?? []).findIndex((t) => t.isPlayer);
      ctx.bus.emit(Spoken, { text: `Stage complete. ${ordinal(stagePlace)} quickest.`, urgent: true });
      if (stagePlace === 1) ctx.bus.emit(CrowdRoused, { session, strength: 1 });
      const earned: LineItem[] = [];
      const deaf = ctx.bus.on(CreditsEarned, ({ items }) => earned.push(...items));
      let record = false;
      if (place !== null) {
        const { def } = after;
        record = book.note(def.id, { place, total: standings(after).find((o) => o.isPlayer)?.total ?? Infinity });
        const prize = def.purse[place - 1] ?? 0;
        if (prize > 0) club.award(prize, `${def.name}, ${ordinal(place)}`);
        if (place === 1) club.honour('rally');
        if (place === 1 && def.difficulty === 'hard') club.honour('long-night');
      }
      deaf();
      last = { session, rally: after, record, earned };
      rally = place === null ? after : null;
      ctx.requestSave();
    };

    ctx.services.get(SessionLayers).add({
      id: 'rally',
      order: 46,
      create: (session) => {
        const { config, track, player: me } = session;
        if (config.mode !== 'rally' || !rally || !me || config.limit.kind !== 'laps') return null;
        const { length } = track.center;
        const reader = createReader(paceNotes(track), length, config.limit.laps);
        const others = createTimekeeper(othersOf(rally, config), track);
        const display = createNotesDisplay();
        const half = Math.max(1, Math.round(track.checkpoints.length / 2));
        let gate = 0;
        /** Metres since the start line; on the grid a little less than none. */
        const run = (): number => {
          const on = wrap(me.s - track.startS, length);
          return me.lapTime === null ? on - length : me.lap * length + on;
        };
        const offs = [
          ctx.bus.on(SessionFinished, (e) => {
            if (e.session === session) settle(session, e.results, me, others);
          }),
          ctx.bus.on(GatePassed, (e) => {
            if (e.session !== session || e.index !== me.index) return;
            const at = gate++;
            const best = others.split(at);
            if (at > 0 && at % half === 0 && best && me.clock !== null) display.split(me.clock + me.penalty - best.time, best.name);
          }),
        ];
        return {
          update: ({ dt }) => {
            others.work(WORK);
            const visible = ctx.nav.current === 'race' && !race.paused;
            const driving = !me.finished && me.resetting === 0;
            display.show(visible && !me.finished, reader.ahead(run(), 3));
            if (!visible) return;
            display.tick(dt);
            const text = driving ? reader.read(run(), me.car.speed) : null;
            if (text) ctx.bus.emit(Spoken, { text, urgent: true });
          },
          dispose: () => {
            for (const off of offs) off();
            display.dispose();
          },
        };
      },
    });
  },
};
