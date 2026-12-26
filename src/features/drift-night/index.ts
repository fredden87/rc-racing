import type { Slice } from '@/shared';
import { defineService } from '@/shared';
import type { LineItem } from '@/features/progression';
import { CreditsEarned, ProgressionService } from '@/features/progression';
import type { Session } from '@/features/race';
import { CrowdRoused, DriftLapJudged, DriftMarked, RaceControlService, SessionFinished, SessionLayers } from '@/features/race';
import { createDriftMarks } from '@/features/tracks';
import { placeOf, purseFor } from './card';
import { createDriftDisplay } from './ui/display';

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

export interface DriftNight {
  readonly last: DriftReport | null;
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

/** Sideways round the roof of a car park in a car lent by the club, before three judges. */
export const driftNightSlice: Slice = {
  id: 'drift-night',
  register: (ctx) => {
    const race = ctx.services.get(RaceControlService);
    const club = ctx.services.get(ProgressionService);
    let best: number | null = null;
    let last: DriftReport | null = null;
    ctx.saves.add({
      id: 'drift-night',
      version: 1,
      dump: () => ({ best }),
      load: (data) => {
        best = readBest(data);
      },
      reset: () => {
        best = null;
      },
    });
    ctx.services.provide(DriftNightService, {
      get last() {
        return last;
      },
      get best() {
        return best;
      },
    });

    const settle = (session: Session): void => {
      const { drift } = session;
      if (!drift || !session.player) return;
      const { points } = drift;
      const place = placeOf(points);
      const earned: LineItem[] = [];
      const deaf = ctx.bus.on(CreditsEarned, ({ items }) => earned.push(...items));
      const prize = purseFor(place) - (best === null ? 0 : purseFor(placeOf(best)));
      const record = best === null || points > best;
      if (record) best = points;
      if (prize > 0) club.award(prize, 'Drift night');
      if (points >= SIDEWAYS) club.honour('sideways');
      if (points >= SHOW) club.honour('showman');
      deaf();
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
        const display = createDriftDisplay(session, drift, best === null ? 'Hold the gas and the lock through a bend. Nose to the posts, tail to the stripes.' : '');
        const offs = [
          ctx.bus.on(SessionFinished, (e) => {
            if (e.session === session) settle(session);
          }),
          ctx.bus.on(DriftMarked, (e) => {
            if (e.session !== session) return;
            display.marked(e.mark, e.score);
            if (e.score > 0.7) ctx.bus.emit(CrowdRoused, { session, strength: 0.25 });
          }),
          ctx.bus.on(DriftLapJudged, (e) => {
            if (e.session !== session) return;
            display.lapped();
            ctx.bus.emit(CrowdRoused, { session, strength: e.result.points / 100 });
          }),
        ];
        return {
          update: () => {
            marks.update(ctx.nav.current === 'replay' ? none : (drift.now?.marks ?? none));
            display.update(ctx.nav.current === 'race' && !race.paused);
          },
          dispose: () => {
            for (const off of offs) off();
            marks.dispose();
            display.dispose();
          },
        };
      },
    });
  },
};
