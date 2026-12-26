import { describe, expect, it } from 'vitest';
import type { SaveSection, SliceContext } from '@/shared';
import { createEventBus, createRegistry, createServices, FIXED_DT } from '@/shared';
import { carById, defaultSetup } from '@/features/cars';
import type { BadgeId, Progression } from '@/features/progression';
import { ProgressionService } from '@/features/progression';
import { createSession, LapCompleted, SessionFinished } from '@/features/race';
import { logbookSlice, LogBookService } from './index';

const club = () => {
  const badges: BadgeId[] = [];
  const bus = createEventBus();
  const services = createServices();
  services.provide(ProgressionService, { honour: (id: BadgeId) => badges.push(id) } as unknown as Progression);
  logbookSlice.register({ bus, services, saves: createRegistry<SaveSection>(), requestSave: () => undefined } as unknown as SliceContext);
  const race = (mode: 'practice' | 'quick') => {
    const entry = { carId: 'skitter', power: 'electric', setup: defaultSetup(carById('skitter')), look: { livery: carById('skitter').liveries[0]?.id ?? '', custom: null, number: 7 } } as const;
    const session = createSession(
      { mode, trackId: 'foxhole', time: 'noon', limit: { kind: 'laps', laps: 2 }, start: 'grid', difficulty: 'easy', seed: 3, assists: { steering: 0.5, stability: 0.5 }, entries: [{ ...entry, name: 'Rival', skill: 0.5, driver: 'ai' }, { ...entry, name: 'You', skill: 1, driver: 'player' }] },
      bus,
      null,
    );
    session.step(FIXED_DT);
    return session;
  };
  return { bus, book: services.get(LogBookService), badges, race };
};

describe('writing the log book', () => {
  it('counts the laps of the player only, and mains but no practice', () => {
    const { bus, book, race } = club();
    const session = race('quick');
    bus.emit(LapCompleted, { session, index: 0, lap: 1, time: 20, best: true });
    expect(book.total.laps).toBe(0);
    bus.emit(LapCompleted, { session, index: 1, lap: 1, time: 20, best: true });
    expect(book.of('skitter')).toMatchObject({ laps: 1, metres: session.track.center.length });
    const results = session.results().map((r) => ({ ...r, time: 40, place: r.isPlayer ? 1 : 2 }));
    bus.emit(SessionFinished, { session: race('practice'), results });
    expect(book.total.mains).toBe(0);
    bus.emit(SessionFinished, { session, results });
    expect(book.total).toMatchObject({ mains: 1, wins: 1, podiums: 1 });
  });

  it('hands out a badge for a marathon', () => {
    const { bus, badges, race } = club();
    const session = race('practice');
    const laps = Math.ceil(42_195 / session.track.center.length);
    for (let lap = 1; lap < laps; lap++) bus.emit(LapCompleted, { session, index: 1, lap, time: 20, best: false });
    expect(badges).toEqual([]);
    bus.emit(LapCompleted, { session, index: 1, lap: laps, time: 20, best: false });
    expect(badges).toEqual(['marathon']);
  });
});
