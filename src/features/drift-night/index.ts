import type { Slice } from '@/shared';
import { defineService } from '@/shared';
import type { LineItem } from '@/features/progression';
import { CreditsEarned, ProgressionService } from '@/features/progression';
import type { Session, SessionConfig } from '@/features/race';
import type { TimeOfDay } from '@/features/tracks';
import { CrowdRoused, DriftLapJudged, DriftMarked, RaceControlService, SessionFinished, SessionLayers } from '@/features/race';
import { createDriftMarks } from '@/features/tracks';
import type { Battle } from './battle';
import { battleRun, openBattle, outcome, RIVALS, withRun } from './battle';
import { placeOf, purseFor } from './card';
import { createDriftDisplay } from './ui/display';

export type { Battle, Rival, TwinScore } from './battle';
export { battleRun, leadsNext, namesIn, openBattle, outcome, RIVALS, totals, TWIN_LAPS, withRun } from './battle';
export type { Line } from './card';
export { markName } from './ui/display';
export { DRIFT_CARD, DRIFT_LAPS, driftRun, placeOf, purseFor } from './card';

/** The run that has just ended. */
export interface DriftReport {
  readonly session: Session;
  readonly points: number;
  readonly place: number;
  readonly record: boolean;
  readonly earned: readonly LineItem[];
}

/** The run of a battle that has just ended. */
export interface TwinReport {
  readonly session: Session;
  readonly earned: readonly LineItem[];
}

export interface DriftNight {
  readonly last: DriftReport | null;
  /** The twin battle under way or just decided. */
  readonly battle: Battle | null;
  readonly twin: TwinReport | null;
  /** How many of the club, from the first on, the player has beaten in battle. The next one may be met as well. */
  readonly beaten: number;
  /** A new battle against one of `RIVALS`, or against a friend. */
  open(rival: Battle['rival'], time: TimeOfDay, seed: number): void;
  /** Its next run, or null when there is none. */
  next(number: number): SessionConfig | null;
  /** Points of the player's best lap ever, null before the first run. */
  readonly best: number | null;
}
export const DriftNightService = defineService<DriftNight>('drift-night');

/** What a badge is given for. */
const SIDEWAYS = 70;
const SHOW = 90;

/** Reads what a save says about the best lap: anything but a score is refused. */
export const readBest = (data: unknown): number | null => {
  const best = typeof data === 'object' && data !== null ? (data as Record<string, unknown>)['best'] : null;
  if (best === null || best === undefined) return null;
  if (typeof best !== 'number' || !Number.isInteger(best) || best < 0 || best > 100) throw new Error('not points a judge would give');
  return best;
};

/** The same for the battles won. Saves from before there were any say nothing. */
export const readBeaten = (data: unknown): number => {
  const beaten = typeof data === 'object' && data !== null ? (data as Record<string, unknown>)['beaten'] : undefined;
  if (beaten === undefined) return 0;
  if (typeof beaten !== 'number' || !Number.isInteger(beaten) || beaten < 0 || beaten > RIVALS.length) throw new Error('nobody can have beaten that many');
  return beaten;
};

/** Sideways round the roof of a car park in a car lent by the club, before three judges. */
export const driftNightSlice: Slice = {
  id: 'drift-night',
  register: (ctx) => {
    const race = ctx.services.get(RaceControlService);
    const club = ctx.services.get(ProgressionService);
    let best: number | null = null;
    let last: DriftReport | null = null;
    let battle: Battle | null = null;
    let twin: TwinReport | null = null;
    let beaten = 0;
    ctx.saves.add({
      id: 'drift-night',
      version: 1,
      dump: () => ({ best, beaten }),
      load: (data) => {
        [best, beaten] = [readBest(data), readBeaten(data)];
      },
      reset: () => {
        [best, beaten] = [null, 0];
      },
    });
    ctx.services.provide(DriftNightService, {
      get last() {
        return last;
      },
      get best() {
        return best;
      },
      get battle() {
        return battle;
      },
      get twin() {
        return twin;
      },
      get beaten() {
        return beaten;
      },
      open: (rival, time, seed) => {
        // The better lap on the card goes in front first.
        // Between friends the seed tosses a coin.
        battle = openBattle(rival, time, seed, rival === 'friend' ? seed % 2 === 0 : best !== null && placeOf(best) <= RIVALS.length - rival);
        twin = null;
      },
      next: (number) => (battle ? battleRun(battle, number) : null),
    });

    /** What the club pays while `act` runs. */
    const paid = (act: () => void): LineItem[] => {
      const earned: LineItem[] = [];
      const deaf = ctx.bus.on(CreditsEarned, ({ items }) => earned.push(...items));
      act();
      deaf();
      return earned;
    };
    const settleTwin = (session: Session): void => {
      const { drift } = session;
      if (!drift?.twin || !battle) return;
      battle = withRun(battle, drift.points, drift.twin.other.points);
      const { rival } = battle;
      if (rival === 'friend') {
        // Between the two of them: nothing for the book, and nothing is paid.
        twin = { session, earned: [] };
        return;
      }
      const won = outcome(battle) === 'won' && rival >= beaten;
      const earned = paid(() => {
        if (!won) return;
        beaten = rival + 1;
        club.award(RIVALS[rival]?.purse ?? 0, `Beat ${RIVALS[rival]?.name ?? 'a rival'}`);
        if (beaten === RIVALS.length) club.honour('door-to-door');
      });
      twin = { session, earned };
      ctx.requestSave();
    };
    const settle = (session: Session): void => {
      const { drift } = session;
      if (!drift || !session.player) return;
      if (drift.twin) {
        settleTwin(session);
        return;
      }
      const { points } = drift;
      const place = placeOf(points);
      const prize = purseFor(place) - (best === null ? 0 : purseFor(placeOf(best)));
      const record = best === null || points > best;
      if (record) best = points;
      const earned = paid(() => {
        if (prize > 0) club.award(prize, 'Drift night');
        if (points >= SIDEWAYS) club.honour('sideways');
        if (points >= SHOW) club.honour('showman');
      });
      last = { session, points, place, record, earned };
      ctx.requestSave();
    };

    ctx.services.get(SessionLayers).add({
      id: 'drift-night',
      order: 44,
      create: (session, stage) => {
        const { drift } = session;
        if (!drift) return null;
        const marks = createDriftMarks(session.track, stage);
        const none = (session.track.marks ?? []).map(() => null);
        const { player, guest } = session;
        const seats = [
          ...(player ? [{ index: player.index, run: drift, view: stage as typeof stage.guest }] : []),
          ...(guest && drift.twin ? [{ index: guest.index, run: drift.twin.other, view: stage.guest }] : []),
        ].map(({ index, run, view }) => {
          const role = run.twin?.leads ? 'You lead. Drift your own line, the other car has to follow.' : 'You chase. Stay close behind and drift along, but do not hit.';
          const hint = run.twin ? role : best === null ? 'Hold the gas and the lock through a bend. Nose to the posts, tail to the stripes.' : '';
          return { index, run, display: createDriftDisplay(session, run, hint, view) };
        });
        /** Only the leader is judged on the marks. */
        const front = drift.twin && !drift.twin.leads ? drift.twin.other : drift;
        const offs = [
          ctx.bus.on(SessionFinished, (e) => {
            if (e.session === session) settle(session);
          }),
          ctx.bus.on(DriftMarked, (e) => {
            const seat = e.session === session && seats.find((s) => s.index === e.index);
            if (!seat || seat.run !== front) return;
            seat.display.marked(e.mark, e.score);
            if (e.score > 0.7) ctx.bus.emit(CrowdRoused, { session, strength: 0.25 });
          }),
          ctx.bus.on(DriftLapJudged, (e) => {
            const seat = e.session === session && seats.find((s) => s.index === e.index);
            if (!seat) return;
            seat.display.lapped();
            ctx.bus.emit(CrowdRoused, { session, strength: e.result.points / 100 });
          }),
        ];
        return {
          update: () => {
            marks.update(ctx.nav.current === 'replay' ? none : (front.now?.marks ?? none));
            for (const { display } of seats) display.update(ctx.nav.current === 'race' && !race.paused);
          },
          dispose: () => {
            for (const off of offs) off();
            marks.dispose();
            for (const { display } of seats) display.dispose();
          },
        };
      },
    });
  },
};
