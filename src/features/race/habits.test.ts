import { describe, expect, it } from 'vitest';
import type { Difficulty, Habit } from '@/features/ai-drivers';
import { carById, defaultSetup } from '@/features/cars';
import { trackById } from '@/features/tracks';
import { createEventBus } from '@/shared';
import { bestTire, DRIVERS } from './field';
import { createSession } from './session';
import type { EntryConfig, SessionConfig } from './types';

const KNOWN: readonly Habit[] = ['wall', 'diver', 'steady', 'wild', 'starter'];
const NOBODY = { steering: 0.5, stability: 0.5 };

interface Tally {
  /** Average place. */
  place: number;
  /** Metres driven in the first two seconds after the tone, on average. */
  getaway: number;
  resets: number;
  /** Seconds between the quickest and the average lap, on average. */
  scatter: number;
}

/** Races between equals who differ in their habits only, everybody from every place on the grid. */
const season = (trackId: string, difficulty: Difficulty, rounds: number): Map<Habit, Tally> => {
  const book = new Map(KNOWN.map((h) => [h, { place: 0, getaway: 0, resets: 0, scatter: 0 }]));
  const track = trackById(trackId);
  for (let round = 0; round < rounds; round++) {
    const order = KNOWN.map((_, i) => KNOWN[(i + round) % KNOWN.length] as Habit);
    const entries = order.map((habit, i): EntryConfig => ({ name: habit, driver: 'ai', carId: 'quadrel', power: 'electric', setup: { ...defaultSetup(carById('quadrel')), tire: bestTire(track) }, look: { livery: 'signal', custom: null, number: i }, skill: 0.5, standing: 0.5, habit }));
    const config: SessionConfig = { mode: 'quick', trackId, time: 'noon', limit: { kind: 'laps', laps: 6 }, start: 'grid', difficulty, seed: 100 + round * 37, assists: NOBODY, entries };
    const session = createSession(config, createEventBus(), null);
    const line = session.competitors.map((c) => c.progress);
    let early: number[] | null = null;
    for (let i = 0; i < 240 * 400 && session.phase !== 'finished'; i++) {
      session.step(1 / 240);
      if (!early && session.time > 2) early = session.competitors.map((c, i) => c.progress - (line[i] ?? 0));
    }
    for (const r of session.results()) {
      const t = book.get(order[r.index] as Habit) as Tally;
      const laps = r.lapLog.slice(1).map((l) => l.time);
      t.place += r.place / rounds;
      t.resets += session.competitors[r.index]?.resets ?? 0;
      t.scatter += (laps.reduce((a, b) => a + b, 0) / laps.length - Math.min(...laps)) / rounds;
      t.getaway += (early?.[r.index] ?? 0) / rounds;
    }
  }
  return book;
};

describe('habits', () => {
  it('tell drivers apart without making one of them the best', () => {
    const book = season('foxhole', 'medium', 15);
    const of = (habit: Habit): Tally => book.get(habit) as Tally;
    if (process.env['DRIVE_REPORT']) console.table(Object.fromEntries(book));
    // Equals: 3 on average. A single race is anybody's, fifteen leave about 0.4 of luck.
    for (const { place } of book.values()) {
      expect(place).toBeGreaterThan(1.7);
      expect(place).toBeLessThan(4.3);
    }
    expect(of('steady').scatter).toBeLessThan(of('wild').scatter);
    expect(of('steady').resets).toBeLessThan(of('wild').resets);
    for (const h of KNOWN) if (h !== 'starter') expect(of('starter').getaway).toBeGreaterThan(of(h).getaway);
  });

  it('go with the person, not with the race', () => {
    expect(new Set(DRIVERS.map((d) => d.habit)).size).toBe(DRIVERS.length);
  });
});
