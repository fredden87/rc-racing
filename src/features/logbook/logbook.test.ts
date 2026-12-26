import { describe, expect, it } from 'vitest';
import { createLogBook } from './book';
import { logText } from './text';

describe('the log book', () => {
  it('keeps a page for every car and adds them up', () => {
    let saves = 0;
    const book = createLogBook(() => saves++);
    book.lap('skitter', 120.4);
    book.lap('skitter', 120.4);
    book.lap('quadrel', 100);
    book.main('skitter', 1, 2);
    book.main('skitter', 3, 0);
    book.main('quadrel', 5, 1);
    expect(book.service.of('skitter')).toEqual({ laps: 2, metres: 240.8, mains: 2, wins: 1, podiums: 2, marshals: 2 });
    expect(book.service.of('needle').laps).toBe(0);
    expect(book.service.total).toEqual({ laps: 3, metres: 340.8, mains: 3, wins: 1, podiums: 2, marshals: 3 });
    expect(saves).toBe(6);
  });

  it('has no page for cars the club lends', () => {
    const book = createLogBook(() => undefined);
    book.lap('burro', 100);
    expect(book.service.total.laps).toBe(0);
  });

  it('reads in a line', () => {
    const log = { laps: 1, metres: 131, mains: 0, wins: 0, podiums: 0, marshals: 0 };
    expect(logText(log)).toBe('1 lap, 0.1 km.');
    expect(logText({ ...log, laps: 40, metres: 5240, mains: 6, wins: 2, podiums: 3 })).toBe('40 laps, 5.2 km. 6 mains, 2 won, 1 more on the podium.');
    expect(logText({ ...log, mains: 1, podiums: 1 })).toBe('1 lap, 0.1 km. 1 main, 1 on the podium.');
  });

  it('comes back from a save, and refuses a broken one', () => {
    const book = createLogBook(() => undefined);
    book.lap('skitter', 120.4);
    book.main('skitter', 2, 1);
    const saved: unknown = JSON.parse(JSON.stringify(book.section.dump()));
    const other = createLogBook(() => undefined);
    other.section.load(saved);
    expect(other.service.of('skitter')).toEqual({ laps: 1, metres: 120, mains: 1, wins: 0, podiums: 1, marshals: 1 });
    expect(() => other.section.load({ skitter: { laps: -1 } })).toThrow();
    expect(other.service.of('skitter').laps).toBe(1);
    other.section.reset();
    expect(other.service.total.laps).toBe(0);
  });
});
