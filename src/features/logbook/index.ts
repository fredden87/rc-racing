import type { Slice } from '@/shared';
import { ProgressionService } from '@/features/progression';
import { LapCompleted, SessionFinished } from '@/features/race';
import { createLogBook } from './book';
import { LogBookService } from './types';

export { logText } from './text';
export type { CarLog, LogBook } from './types';
export { LogBookService } from './types';

/** A real marathon, driven by a car as long as a forearm. */
const MARATHON = 42_195;

export const logbookSlice: Slice = {
  id: 'logbook',
  register: (ctx) => {
    const book = createLogBook(() => ctx.requestSave());
    ctx.services.provide(LogBookService, book.service);
    ctx.saves.add(book.section);

    ctx.bus.on(LapCompleted, ({ session, index }) => {
      const me = session.player;
      const { mode, duty } = session.config;
      if (!me || me.index !== index || duty || mode === 'freestyle' || mode === 'drift') return;
      book.lap(me.entry.carId, session.track.center.length);
      if (book.service.total.metres >= MARATHON) ctx.services.get(ProgressionService).honour('marathon');
    });
    ctx.bus.on(SessionFinished, ({ session, results }) => {
      const me = session.player;
      const { mode, start, duty } = session.config;
      const mine = results.find((r) => r.isPlayer);
      if (!me || !mine || mine.time === null || duty || start !== 'grid' || results.length < 2 || (mode !== 'quick' && mode !== 'championship')) return;
      book.main(me.entry.carId, mine.place, me.resets);
    });
  },
};
