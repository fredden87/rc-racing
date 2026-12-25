import type { Slice } from '@/shared';
import { createRng, defineService, UiSound } from '@/shared';
import { ReplayService } from '@/features/replay';
import type { LineItem } from '@/features/progression';
import { CreditsEarned, ProgressionService } from '@/features/progression';
import type { Session } from '@/features/race';
import { CrowdRoused, JumpJudged, RaceControlService, RunJudged, SessionFinished, SessionLayers } from '@/features/race';
import { createJudgesTables } from '@/features/tracks';
import { createTrickBook } from './book';
import type { Level, Rival } from './contest';
import { LEVELS, levelFor, rivalsOf } from './contest';
import type { JumpNote } from './tricks';
import { cardsFor, createJudge } from './tricks';
import { createJamDisplay } from './ui/display';

export type { Level, Rival } from './contest';
export { freestyleRun, LEVELS, RUN_SECONDS } from './contest';
export type { JumpNote, TrickName } from './tricks';
export { TRICKS } from './book';

/** How the last run went. */
export interface RunReport {
  readonly session: Session;
  readonly score: number;
  readonly notes: readonly JumpNote[];
  readonly level: Level;
  readonly rivals: readonly Rival[];
  /** 1 = won. */
  readonly place: number;
  readonly record: boolean;
  readonly earned: readonly LineItem[];
}
export interface Freestyle {
  readonly last: RunReport | null;
  /** Points of the best run so far, 0 without any. */
  readonly best: number;
  /** The company the player would jump in now. */
  readonly level: Level;
  /** How often each trick has been landed. */
  readonly landed: ReadonlyMap<string, number>;
}
export const FreestyleService = defineService<Freestyle>('freestyle');

/** A minute and a half alone in the jump yard, with judges. */
export const freestyleSlice: Slice = {
  id: 'freestyle',
  register: (ctx) => {
    const race = ctx.services.get(RaceControlService);
    const book = createTrickBook();
    let last: RunReport | null = null;
    ctx.saves.add({ id: 'freestyle', version: 1, dump: book.dump, load: book.load, reset: book.reset });
    ctx.services.provide(FreestyleService, {
      get last() {
        return last;
      },
      get best() {
        return book.best;
      },
      get level() {
        return levelFor(book.best);
      },
      get landed() {
        return book.landed;
      },
    });

    ctx.services.get(SessionLayers).add({
      id: 'freestyle',
      order: 40,
      create: (session, stage) => {
        const me = session.player;
        if (session.config.mode !== 'freestyle' || !me) return null;
        const judge = createJudge(me, session.track);
        const level = levelFor(book.best);
        const rivals = rivalsOf(level, session.config.seed);
        const display = createJamDisplay(judge, rivals);
        const tables = createJudgesTables(session.track, stage);
        const replay = ctx.services.get(ReplayService);
        const taste = createRng(session.config.seed);
        let told = 0;
        /** Turns of this jump that have been heard to count. */
        let heard = 0;
        const off = ctx.bus.on(SessionFinished, (e) => {
          if (e.session !== session) return;
          const { score } = judge;
          const place = 1 + rivals.filter((r) => r.score >= score).length;
          const earned: LineItem[] = [];
          const deaf = ctx.bus.on(CreditsEarned, ({ items }) => earned.push(...items));
          const prize = score > 0 ? (level.purse[place - 1] ?? 0) : 0;
          const club = ctx.services.get(ProgressionService);
          if (prize > 0) club.award(prize, `Freestyle, ${level.name.toLowerCase()}`);
          const landed = new Set(judge.notes.flatMap((n) => (n.kind === 'landed' ? [n.name] : [])));
          if (landed.has('Backflip') && landed.has('Front flip')) club.honour('both-ways');
          if (landed.has('Double backflip') || landed.has('Double front flip')) club.honour('twice-round');
          if (level === LEVELS.at(-1) && place === 1) club.honour('yard');
          deaf();
          last = { session, score, notes: [...judge.notes], level, rivals, place, record: book.book(score, judge.notes), earned };
          ctx.bus.emit(RunJudged, { session, score, place });
          ctx.requestSave();
        });
        return {
          afterStep: (dt) => {
            // The horn has gone: what the car does now is for nobody.
            if (session.phase === 'racing') judge.step(dt);
          },
          update: ({ dt }) => {
            const news = judge.notes.length > told ? judge.notes[judge.notes.length - 1] : undefined;
            told = judge.notes.length;
            if (news) {
              tables.show(news.ramp, cardsFor(news, taste), session.time);
              ctx.bus.emit(JumpJudged, { session, name: news.name, points: news.points });
              ctx.bus.emit(UiSound, news.kind === 'landed' ? 'accept' : 'deny');
              ctx.bus.emit(CrowdRoused, { session, strength: news.kind === 'landed' ? Math.min(1, 0.25 + news.points / 300) : 0.5 });
            }
            // A click for every turn that is there: whoever hears it can let go, with the eyes on the car.
            const counted = judge.flight?.counted ?? 0;
            if (counted > heard) ctx.bus.emit(UiSound, 'move');
            heard = judge.flight ? Math.max(heard, counted) : 0;
            tables.update(session.time - (replay.ago ?? 0));
            display.update(dt, ctx.nav.current === 'race' && !race.paused);
          },
          dispose: () => {
            off();
            tables.dispose();
            display.dispose();
          },
        };
      },
    });
  },
};
