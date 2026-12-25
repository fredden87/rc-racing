import { describe, expect, it } from 'vitest';
import { createGapBook } from './gaps';

describe('the gaps between the cars', () => {
  it('measures gaps at the same gate and counts laps down', () => {
    const book = createGapBook(4);
    for (let i = 0; i < 9; i++) book.pass(0, i * 5);
    for (let i = 0; i < 3; i++) book.pass(1, i * 5 + 1.5);
    expect(book.gap(1, 0, 11.5)).toEqual({ laps: 1, seconds: 1.5 });
    expect(book.gap(0, 0, 40)).toEqual({ laps: 0, seconds: 0 });
    expect(book.gap(2, 0, 40)).toBeNull();
  });

  it('never shows a car closer than one that runs ahead of it', () => {
    const book = createGapBook(6);
    const starts = [0, 0.3, 0.5, 0.7];
    // Everybody loses a little more time per gate than the car in front.
    const passes = starts.flatMap((late, i) => Array.from({ length: 5 }, (_, gate) => ({ i, at: late + gate * (4 + i * 0.6) })));
    passes.sort((a, b) => a.at - b.at);
    let next = 0;
    for (let now = 2; now < 22; now += 0.1) {
      for (let p = passes[next]; p && p.at <= now; p = passes[++next]) book.pass(p.i, p.at);
      const shown = starts.map((_, i) => book.gap(i, 0, now)?.seconds ?? -1);
      expect(shown, `at ${now.toFixed(1)} s`).toEqual([...shown].sort((a, b) => a - b));
    }
  });

  it('tells what a lap does to the gap between two cars', () => {
    const book = createGapBook(4);
    // The rear car makes up a tenth at each gate.
    for (let i = 0; i < 10; i++) book.pass(0, i * 5);
    for (let i = 0; i < 4; i++) book.pass(1, 2 + i * 4.9);
    expect(book.chase(1, 0, 16.8)).toMatchObject({ laps: 1, trend: null });
    for (let i = 4; i < 8; i++) book.pass(1, 2 + i * 4.9);
    const chase = book.chase(1, 0, 36.4);
    expect(chase?.seconds).toBeCloseTo(1.3);
    expect(chase?.trend).toBeCloseTo(-0.4);
    expect(book.chase(0, 1, 45)).toBeNull();
    // Overtaken since a lap ago: the change counts from the wrong side of nothing.
    const swap = createGapBook(1);
    [0, 11].forEach((t) => swap.pass(0, t));
    [1, 10].forEach((t) => swap.pass(1, t));
    expect(swap.chase(0, 1, 11)?.trend).toBeCloseTo(2);
  });
});
