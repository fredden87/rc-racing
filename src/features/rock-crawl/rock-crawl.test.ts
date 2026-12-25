import { describe, expect, it } from 'vitest';
import { BOULDERS } from '@/features/tracks';
import { createCrawlBook } from './book';
import { better, cardOf, placeOf, purseFor } from './card';

describe('the card', () => {
  it('puts points before time, and a go in time before one without', () => {
    expect(better({ points: 3, time: 200 }, { points: 4, time: 90 })).toBe(true);
    expect(better({ points: 3, time: 90 }, { points: 3, time: 200 })).toBe(true);
    expect(better({ points: 3, time: null }, { points: 3, time: 299 })).toBe(false);
    for (const { id } of BOULDERS) {
      const card = cardOf(id);
      expect(card).toHaveLength(5);
      card.slice(1).forEach((l, i) => expect(better(card[i] ?? l, l)).toBe(true));
      expect(placeOf(id, { points: 0, time: 60 })).toBe(1);
      expect(placeOf(id, { points: 500, time: null })).toBe(6);
      expect(purseFor(id, 1)).toBeGreaterThan(purseFor(id, 3));
      expect(purseFor(id, 4)).toBe(0);
    }
  });

  it('keeps the best go and survives being saved', () => {
    const book = createCrawlBook();
    expect(book.note('molars', { points: 20, time: 180 })).toBe(true);
    expect(book.note('molars', { points: 21, time: 100 })).toBe(false);
    expect(book.note('goatpath', { points: 80, time: null })).toBe(true);
    const copy = createCrawlBook();
    copy.load(JSON.parse(JSON.stringify(book.dump())));
    expect(copy.best('molars')).toEqual({ points: 20, time: 180 });
    expect(copy.best('goatpath')).toEqual({ points: 80, time: null });
    expect(copy.best('stairwell')).toBeNull();
    expect(() => copy.load({ molars: { points: 'none', time: 3 } })).toThrow();
    expect(copy.best('molars')).toEqual({ points: 20, time: 180 });
  });
});
