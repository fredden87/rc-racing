import { describe, expect, it } from 'vitest';
import { createEventBus, FIXED_DT } from '@/shared';
import { CountdownTick, createField, createSession, fieldPace, headStartsFor, withHandicap } from '@/features/race';
import type { SessionConfig } from '@/features/race';
import { trackById } from '@/features/tracks';

const REPORT = process.env['DRIVE_REPORT'] === '1';
const entry = (trackId: string, seed: number, difficulty: SessionConfig['difficulty']): SessionConfig => {
  const limit = { kind: 'time', seconds: 120 } as const;
  return {
    mode: 'quick', trackId, time: 'noon', limit, start: 'grid', difficulty, seed, assists: { steering: 0.5, stability: 0.5 },
    entries: createField(trackById(trackId), null, 5, seed, { openClass: true, lots: true, tuned: { limit, difficulty } }),
  };
};
/** Metres between the first and the last car after two minutes, and who leads. */
const race = (config: SessionConfig): { spread: number; first: string } => {
  const s = createSession(config, createEventBus(), null);
  for (let i = 0; i < 124 / FIXED_DT; i++) s.step(FIXED_DT);
  const run = [...s.competitors].sort((a, b) => b.progress - a.progress);
  return { spread: (run[0]?.progress ?? 0) - (run.at(-1)?.progress ?? 0), first: run[0]?.entry.name ?? '' };
};

describe('a handicap', () => {
  it('gives the slowest the start, and never a car the wait of a lap', () => {
    expect(headStartsFor([22, 21, 20], { kind: 'laps', laps: 5 })).toEqual([0, 5, 10]);
    expect(headStartsFor([24, 22], { kind: 'time', seconds: 120 })).toEqual([0, 10]);
    expect(Math.max(...headStartsFor([30, 20], { kind: 'laps', laps: 20 }))).toBeLessThan(25);
    expect(headStartsFor([20, 20], { kind: 'laps', laps: 9 })).toEqual([0, 0]);
  });

  it('puts the player where their pace belongs', () => {
    const base = entry('foxhole', 3, 'medium');
    const me = { ...(base.entries[0] as (typeof base.entries)[number]), name: 'You', driver: 'player' as const };
    const config = { ...base, entries: [...base.entries, me] };
    const quick = withHandicap(config, 15);
    expect(quick.entries.at(-1)?.name).toBe('You');
    expect(quick.headStarts?.at(-1)).toBeGreaterThan(8);
    expect(quick.headStarts?.[0]).toBe(0);
    const slow = withHandicap(config, 60);
    expect(slow.entries[0]?.name).toBe('You');
    expect(fieldPace(config)[5]).toBeNull();
  });

  it('holds each car until its turn, the people too', () => {
    const bus = createEventBus();
    const counted: number[] = [];
    bus.on(CountdownTick, (e) => counted.push(e.seconds));
    const base = entry('foxhole', 3, 'medium');
    const s = createSession({ ...base, entries: base.entries.map((e, i) => (i === 1 ? { ...e, driver: 'player' as const } : e)), headStarts: [0, 3, 5, 6, 7] }, bus, (car) => (car.input.throttle = 1));
    while (s.phase !== 'racing') s.step(FIXED_DT);
    for (let i = 0; i < 2 / FIXED_DT; i++) s.step(FIXED_DT);
    // The tone stands for nought: nothing else may count it.
    expect(counted).toEqual([3, 2, 1]);
    expect(s.player?.car.held).toBe(true);
    expect(s.player?.penalty).toBe(0);
    expect(s.startsIn(1)).toBeCloseTo(1, 1);
    expect(s.competitors[0]?.progress).toBeGreaterThan(1);
    for (let i = 0; i < 3 / FIXED_DT; i++) s.step(FIXED_DT);
    expect(s.startsIn(1)).toBe(0);
    expect(s.player?.car.held).toBe(false);
  });

  it('brings the field together at the end', () => {
    const sum = { plain: 0, even: 0 };
    const winners = new Set<string>();
    for (const [trackId, seed] of [['foxhole', 11], ['backyard', 12], ['larchhollow', 13], ['touchline', 14], ['foxhole', 15], ['boxwood', 16]] as const) {
      const config = entry(trackId, seed, 'medium');
      const [plain, even] = [race(config), race(withHandicap(config, null))];
      if (REPORT) console.log('handicap', trackId, plain.spread.toFixed(1), even.spread.toFixed(1), plain.first, even.first);
      sum.plain += plain.spread;
      sum.even += even.spread;
      winners.add(even.first);
    }
    expect(sum.even).toBeLessThan(sum.plain * 0.6);
    expect(winners.size).toBeGreaterThan(1);
  });
});
