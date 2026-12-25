import { describe, expect, it } from 'vitest';
import { DRIVERS } from '@/features/race';
import type { ResultRow } from '@/features/race';
import { createRanking } from './ranking';

/** A main in which the player comes home at `place` of six. */
const main = (place: number): ResultRow[] => {
  const names = DRIVERS.map((d) => d.name as string);
  names.splice(place - 1, 0, 'You');
  return names.map((name, i) => ({ index: i, name, isPlayer: name === 'You', place: i + 1, time: 120 + i, laps: 6, bestLap: 19, stops: 0, penalty: 0, lapLog: [] }));
};
const after = (races: number, place: number, difficulty: 'easy' | 'medium' | 'hard') => {
  const book = createRanking(() => undefined);
  for (let i = 0; i < races; i++) book.race({ start: 'grid', difficulty }, main(place));
  return book;
};
const me = (book: ReturnType<typeof createRanking>) => ({ place: book.service.table.findIndex((r) => r.isPlayer) + 1, points: book.service.table.find((r) => r.isPlayer)?.points ?? 0 });

describe('the club ranking', () => {
  it('starts a newcomer last and takes a run of wins to lead', () => {
    expect(me(after(0, 1, 'medium'))).toEqual({ place: 6, points: 800 });
    expect(me(after(2, 1, 'medium')).place).toBe(6);
    expect(me(after(12, 1, 'medium')).place).toBe(1);
  });

  it('gives more for beating a field that races in earnest', () => {
    const gain = (['easy', 'medium', 'hard'] as const).map((d) => me(after(1, 1, d)).points);
    expect(gain[0]).toBeGreaterThan(800);
    expect(gain[1]).toBeGreaterThan(gain[0] ?? 0);
    expect(gain[2]).toBeGreaterThan(gain[1] ?? 0);
    // Always last costs points, but never everything.
    expect(me(after(1, 6, 'easy')).points).toBeLessThan(800);
    expect(me(after(500, 6, 'easy')).points).toBeGreaterThanOrEqual(100);
  });

  it('says whom the player passed, and remembers who was beaten', () => {
    const book = after(0, 1, 'medium');
    const passed: string[] = [];
    for (let i = 0; i < 20; i++) {
      book.race({ start: 'grid', difficulty: 'medium' }, main(3));
      const move = book.service.last;
      if (move && move.to < move.from) expect(move.passed).toHaveLength(move.from - move.to);
      passed.push(...(move?.passed ?? []));
    }
    expect(passed.length).toBeGreaterThan(0);
    const [first, , third] = DRIVERS;
    expect(book.service.table.find((r) => r.name === first.name)).toMatchObject({ met: 20, beaten: 0 });
    expect(book.service.table.find((r) => r.name === third.name)).toMatchObject({ met: 20, beaten: 20 });
  });

  it('leaves out heats and races without a regular', () => {
    const book = after(1, 1, 'medium');
    const points = me(book).points;
    book.race({ start: 'staggered', difficulty: 'medium' }, main(1));
    expect(book.service.last).toBeNull();
    book.race({ start: 'grid', difficulty: 'medium' }, main(1).filter((r) => r.isPlayer));
    expect(me(book).points).toBe(points);
    expect(book.service.races).toBe(1);
  });

  it('is saved, and refuses nonsense', () => {
    const book = after(5, 2, 'hard');
    const copy = createRanking(() => undefined);
    copy.section.load(JSON.parse(JSON.stringify(book.section.dump())));
    expect(copy.service.table).toEqual(book.service.table);
    expect(() => copy.section.load({ mine: 'lots', races: 1 })).toThrow();
    expect(copy.service.table).toEqual(book.service.table);
    copy.section.reset();
    expect(me(copy).points).toBe(800);
  });
});
