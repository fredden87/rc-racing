import { describe, expect, it } from 'vitest';
import { createPaceBook } from './pace';

const lap = (time: number, note: 'clean' | 'stop' | 'marshal' = 'clean') => ({ time, note });

describe('the book of the handicapper', () => {
  it('goes by the clean laps of the latest race on the same track, power and weather', () => {
    const book = createPaceBook();
    expect(book.of('foxhole', 'nitro', 'dry')).toBeNull();
    expect(book.note({ trackId: 'foxhole' }, 'nitro', [lap(40), lap(25), lap(60, 'marshal'), lap(27)])).toBe(true);
    expect(book.of('foxhole', 'nitro', 'dry')).toBe(26);
    expect(book.of('foxhole', 'electric', 'dry')).toBeNull();
    expect(book.of('foxhole', 'nitro', 'wet')).toBeNull();
    book.note({ trackId: 'foxhole', weather: 'dry' }, 'nitro', [lap(30), lap(24), lap(24)]);
    expect(book.of('foxhole', 'nitro', undefined)).toBe(24);
  });

  it('learns nothing from a race without two clean laps', () => {
    const book = createPaceBook();
    expect(book.note({ trackId: 'foxhole' }, 'nitro', [lap(20), lap(25), lap(30, 'stop')])).toBe(false);
    expect(book.of('foxhole', 'nitro', 'dry')).toBeNull();
  });

  it('survives a save, stays small and refuses nonsense', () => {
    const book = createPaceBook();
    for (let i = 0; i < 80; i++) book.note({ trackId: `own-${i}` }, 'electric', [lap(20), lap(20), lap(20)]);
    const copy = createPaceBook();
    copy.load(JSON.parse(JSON.stringify(book.dump())));
    expect(copy.of('own-79', 'electric', 'dry')).toBe(20);
    expect(copy.of('own-0', 'electric', 'dry')).toBeNull();
    for (const bad of [null, {}, { laps: { foxhole: 20 } }, { laps: { 'foxhole|nitro|dry': -1 } }]) expect(() => copy.load(bad)).toThrow();
  });
});
