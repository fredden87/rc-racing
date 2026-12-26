import { describe, expect, it } from 'vitest';
import type { ResultRow } from '@/features/race';
import type { Ranked } from '@/features/progression';
import { createSponsorBook } from './book';
import type { Driven } from './firms';
import { FIRMS, LEVELS, RACES } from './firms';

const row = (index: number, place: number, change: Partial<ResultRow> = {}): ResultRow => ({ index, name: index === 5 ? 'You' : `Rival ${index}`, isPlayer: index === 5, place, time: 100 + place, laps: 6, bestLap: 15 + place / 10, stops: 0, penalty: 0, lapLog: [], ...change });

/** A main in which the player starts last of six and comes in at `place`. */
const main = (place: number, change: Partial<Driven> = {}): Driven => {
  const others = [1, 2, 3, 4, 5, 6].filter((p) => p !== place);
  return { trackId: 'foxhole', time: 'noon', difficulty: 'easy', power: 'electric', cars: 6, grid: 6, marshals: 0, results: [...others.map((p, i) => row(i, p)), row(5, place)], ...change };
};

const club = (place = 6) => {
  const table = Array.from({ length: 6 }, (_, i): Ranked => ({ name: `Rival ${i}`, number: i, isPlayer: i === place - 1, points: 1000 - i, met: 0, beaten: 0 }));
  const paid: number[] = [];
  const works: number[] = [];
  const book = createSponsorBook({ table: () => table, pay: (credits) => paid.push(credits), changed: () => undefined, works: () => works.push(paid.length) });
  return { book, sponsors: book.service, paid, works };
};

describe('a deal', () => {
  it('pays for every good main and more once it is met', () => {
    const { book, sponsors, paid } = club();
    expect(sponsors.sign('kilowatt')).toBe(true);
    book.race(main(2));
    book.race(main(4));
    expect(sponsors.last?.kind).toBe('missed');
    book.race(main(1));
    expect(paid).toEqual([90, 90]);
    expect(sponsors.deal).toMatchObject({ raced: 3, good: 2 });
    book.race(main(3));
    expect(paid).toEqual([90, 90, 90, 300]);
    expect(sponsors.deal).toBeNull();
    expect(sponsors.last?.kind).toBe('met');
  });

  it('is over, at no cost, as soon as it cannot be met', () => {
    const { book, sponsors, paid } = club();
    sponsors.sign('kilowatt');
    for (let i = 0; i < 3; i++) book.race(main(5));
    expect(sponsors.deal).toBeNull();
    expect(sponsors.last?.kind).toBe('over');
    expect(paid).toEqual([]);
  });

  it('leaves out mains it is not about', () => {
    const { book, sponsors } = club();
    sponsors.sign('kilowatt');
    book.race(main(6, { power: 'nitro' }));
    expect(sponsors.last).toMatchObject({ kind: 'uncounted' });
    book.race(main(3, { cars: 3 }));
    book.race(null);
    expect(sponsors.last).toBeNull();
    expect(sponsors.deal).toMatchObject({ raced: 0, good: 0 });
  });

  it('asks for a better field and pays more every time it is renewed', () => {
    const { book, sponsors, works } = club();
    const offer = () => sponsors.offers.find((o) => o.firm.id === 'kilowatt');
    const pay = [offer()?.pay ?? 0];
    for (const { field } of LEVELS) {
      sponsors.sign('kilowatt');
      if (field !== 'easy') expect(sponsors.outside(main(1))).toContain(field);
      for (let i = 0; i < 3; i++) book.race(main(1, { difficulty: field }));
      expect(sponsors.deal).toBeNull();
      expect(works).toHaveLength(field === 'hard' ? 1 : 0);
      pay.push(offer()?.pay ?? 0);
    }
    expect(pay).toEqual([90, 140, 220, 220]);
  });

  it('says during a race whether it is about to be a good one', () => {
    const { sponsors } = club();
    expect(sponsors.watch(main(1))).toBeNull();
    sponsors.sign('kilowatt');
    expect(sponsors.watch(main(3, { results: main(3).results.map((r) => ({ ...r, time: null })) }))).toEqual({ brand: 'kilowatt', brief: 'Top three', state: 'on' });
    expect(sponsors.watch(main(4))?.state).toBe('off');
    expect(sponsors.watch(main(1, { power: 'nitro' }))).toBeNull();
    expect(sponsors.deal).toMatchObject({ raced: 0, good: 0 });
    sponsors.leave();
    sponsors.sign('mudlark');
    expect(sponsors.watch(main(6))?.state).toBe('on');
    expect(sponsors.watch(main(1, { marshals: 1 }))?.state).toBe('gone');
  });

  it('comes one at a time and can be ended', () => {
    const { sponsors } = club();
    sponsors.sign('parrot');
    expect(sponsors.sign('kilowatt')).toBe(false);
    sponsors.leave();
    expect(sponsors.sign('kilowatt')).toBe(true);
  });

  it('is offered from a place on the club ranking up', () => {
    expect(club(6).sponsors.offers.filter((o) => o.open).map((o) => o.firm.id)).toEqual(['kilowatt', 'parrot', 'mudlark']);
    expect(club(6).sponsors.sign('hobbies')).toBe(false);
    expect(club(1).sponsors.offers.every((o) => o.open)).toBe(true);
  });

  it('survives a save, and refuses a broken one without changing anything', () => {
    const one = club(3);
    one.sponsors.sign('hobbies');
    one.book.race(main(1));
    const saved: unknown = JSON.parse(JSON.stringify(one.book.section.dump()));
    const other = club();
    other.book.section.load(saved);
    expect(other.sponsors.deal).toEqual(one.sponsors.deal);
    expect(() => other.book.section.load({ met: {}, deal: { firm: 'nobody' } })).toThrow('bad sponsors');
    expect(other.sponsors.deal).toEqual(one.sponsors.deal);
  });
});

describe('what the firms want', () => {
  const judge = (id: string, race: Driven, rival = ''): string => {
    const firm = FIRMS.find((f) => f.id === id);
    const me = race.results.find((r) => r.isPlayer);
    if (!firm || !me) throw new Error('nobody to judge');
    if (firm.outside(race) || firm.onTheDay?.(race, me, rival) === false) return 'uncounted';
    return firm.good(race, me, rival) ? 'good' : 'missed';
  };

  it('can always be reached in the mains there are', () => {
    for (const f of FIRMS) expect(f.need).toBeLessThan(RACES);
  });
  it('Mudlark: loose ground without a marshal', () => {
    expect(judge('mudlark', main(6))).toBe('good');
    expect(judge('mudlark', main(1, { marshals: 1 }))).toBe('missed');
    expect(judge('mudlark', main(1, { trackId: 'boxwood' }))).toBe('uncounted');
  });
  it('Slidewell: the fastest lap', () => {
    expect(judge('slidewell', main(1))).toBe('good');
    expect(judge('slidewell', main(2))).toBe('missed');
  });
  it('Voltage Orchard: three places from the back half of the grid', () => {
    expect(judge('orchard', main(3))).toBe('good');
    expect(judge('orchard', main(4))).toBe('missed');
    expect(judge('orchard', main(1, { grid: 3 }))).toBe('uncounted');
  });
  it('Night Owl: outdoors after dark', () => {
    expect(judge('owl', main(2, { time: 'night' }))).toBe('good');
    expect(judge('owl', main(3, { time: 'dusk' }))).toBe('missed');
    expect(judge('owl', main(1))).toBe('uncounted');
    expect(judge('owl', main(1, { time: 'night', trackId: 'boxwood' }))).toBe('uncounted');
  });
  it('Grip & Son: ahead of the one they name', () => {
    expect(judge('hobbies', main(2), 'Rival 4')).toBe('good');
    expect(judge('hobbies', main(2), 'Rival 0')).toBe('missed');
    expect(judge('hobbies', main(2), 'Somebody else')).toBe('uncounted');
  });
  it('podiums count in a knockout too, where only the winner has a time', () => {
    const race = main(2);
    const results = race.results.map((r) => (r.isPlayer ? { ...r, time: null, out: 5 } : r));
    expect(judge('kilowatt', { ...race, results })).toBe('good');
  });
});
