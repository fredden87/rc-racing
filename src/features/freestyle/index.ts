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
  /** The friend who jumped at the same time, if there was one: then nobody else counts. */
  readonly duel: { readonly name: string; readonly score: number; readonly notes: readonly JumpNote[] } | null;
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

/** A minute and a half in the jump yard, with judges: alone against a list, or side by side with a friend. */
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
        const friend = session.guest;
        const level = levelFor(book.best);
        // Two friends jump for each other: nobody else is on the list, and nothing goes into the book.
        const rivals = friend ? [] : rivalsOf(level, session.config.seed);
        const tables = createJudgesTables(session.track, stage);
        const replay = ctx.services.get(ReplayService);
        const taste = createRng(session.config.seed);
        const seats = [{ car: me, view: stage as typeof stage.guest }, ...(friend ? [{ car: friend, view: stage.guest }] : [])].map(({ car, view }) => ({
          car,
          view,
          judge: createJudge(car, session.track),
          told: 0,
          /** Turns of this jump that have been heard to count. */
          heard: 0,
        }));
        const displays = seats.map((seat) => {
          const other = seats.find((s) => s !== seat);
          const { entry } = seat.car;
          return createJamDisplay(
            seat.judge,
            seat.view,
            friend ? entry.name : 'Freestyle',
            other
              ? [
                  {
                    name: other.car.entry.name,
                    get score() {
                      return other.judge.score;
                    },
                  },
                ]
              : rivals,
          );
        });
        const [mine, theirs] = seats;
        const off = ctx.bus.on(SessionFinished, (e) => {
          if (e.session !== session || !mine) return;
          const { score, notes } = mine.judge;
          if (theirs) {
            const duel = { name: theirs.car.entry.name, score: theirs.judge.score, notes: [...theirs.judge.notes] };
            const place = duel.score > score ? 2 : 1;
            last = { session, score, notes: [...notes], level, rivals, duel, place, record: false, earned: [] };
            ctx.bus.emit(RunJudged, { session, score, place, friend: duel.score });
            return;
          }
          const place = 1 + rivals.filter((r) => r.score >= score).length;
          const earned: LineItem[] = [];
          const deaf = ctx.bus.on(CreditsEarned, ({ items }) => earned.push(...items));
          const prize = score > 0 ? (level.purse[place - 1] ?? 0) : 0;
          const club = ctx.services.get(ProgressionService);
          if (prize > 0) club.award(prize, `Freestyle, ${level.name.toLowerCase()}`);
          const landed = new Set(notes.flatMap((n) => (n.kind === 'landed' ? [n.name] : [])));
          if (landed.has('Backflip') && landed.has('Front flip')) club.honour('both-ways');
          if (landed.has('Double backflip') || landed.has('Double front flip')) club.honour('twice-round');
          if (level === LEVELS.at(-1) && place === 1) club.honour('yard');
          deaf();
          last = { session, score, notes: [...notes], level, rivals, duel: null, place, record: book.book(score, notes), earned };
          ctx.bus.emit(RunJudged, { session, score, place, friend: null });
          ctx.requestSave();
        });
        return {
          afterStep: (dt) => {
            // The horn has gone: what the cars do now is for nobody.
            if (session.phase === 'racing') for (const { judge } of seats) judge.step(dt);
          },
          update: ({ dt }) => {
            for (const seat of seats) {
              const { notes, flight } = seat.judge;
              const news = notes.length > seat.told ? notes[notes.length - 1] : undefined;
              seat.told = notes.length;
              if (news) {
                tables.show(news.ramp, cardsFor(news, taste), session.time);
                ctx.bus.emit(JumpJudged, { session, index: seat.car.index, name: news.name, points: news.points });
                ctx.bus.emit(UiSound, news.kind === 'landed' ? 'accept' : 'deny');
                ctx.bus.emit(CrowdRoused, { session, strength: news.kind === 'landed' ? Math.min(1, 0.25 + news.points / 300) : 0.5 });
              }
              // A click for every turn that is there: whoever hears it can let go, with the eyes on the car.
              const counted = flight?.counted ?? 0;
              if (counted > seat.heard) ctx.bus.emit(UiSound, 'move');
              seat.heard = flight ? Math.max(seat.heard, counted) : 0;
            }
            tables.update(session.time - (replay.ago ?? 0));
            for (const d of displays) d.update(dt, ctx.nav.current === 'race' && !race.paused);
          },
          dispose: () => {
            off();
            tables.dispose();
            for (const d of displays) d.dispose();
          },
        };
      },
    });
  },
};
