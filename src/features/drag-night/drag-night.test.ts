import { describe, expect, it } from 'vitest';
import { createEventBus, FIXED_DT } from '@/shared';
import { carById, defaultSetup } from '@/features/cars';
import type { EntryConfig, Session } from '@/features/race';
import { createDragSession } from '@/features/race';
import { buildTrack, DRAG_STRIP } from '@/features/tracks';
import { createDragBook } from './book';
import type { Evening } from './evening';
import { afterPass, COMPANY, nextPass, nextRival, openEvening, purseOf } from './evening';

const track = buildTrack(DRAG_STRIP);
const me: EntryConfig = {
  name: 'You', driver: 'player', carId: 'skitter', power: 'electric', skill: 1, setup: { ...defaultSetup(carById('skitter')), tire: 'slick' },
  look: { livery: carById('skitter').liveries[0]?.id ?? '', custom: null, number: 7 },
};
/** One pass with a person who goes so many seconds after the green light, or before it. */
const drive = (evening: Evening, delay: number): Session => {
  const s: Session = createDragSession(nextPass(evening, { steering: 0.5, stability: 0.5 }), createEventBus(), (car) => {
    const lane = s.player && s.drag?.lanes[s.player.index];
    car.input.throttle = lane && s.drag && s.drag.clock - lane.green >= delay ? 1 : 0;
  }, track);
  while (s.phase !== 'finished') s.step(FIXED_DT);
  return s;
};
const night = (company: number, seed: number, delay: number): Evening => {
  let e = openEvening(me, COMPANY[company] ?? COMPANY[0], 'dusk', seed);
  while (!e.ended) e = afterPass(e, drive(e, delay));
  return e;
};

describe('a drag night', () => {
  it('draws eight different drivers, the player among them', () => {
    COMPANY.forEach((c) => {
      const e = openEvening(me, c, 'dusk', 5);
      expect(new Set(e.drivers.map((d) => d.name)).size).toBe(8);
      expect(e.drivers.filter((d) => d.driver === 'player')).toHaveLength(1);
      expect(nextRival(e)?.driver).toBe('ai');
    });
    expect(openEvening(me, COMPANY[0], 'dusk', 5)).toEqual(openEvening(me, COMPANY[0], 'dusk', 5));
  });

  it('halves the field every round until one is left', () => {
    const e = night(0, 3, -0.08);
    expect(e.ended).toBe('won');
    expect(e.rounds.map((r) => r.length)).toEqual([4, 2, 1]);
    expect(e.drivers).toEqual([me]);
    for (const [i, round] of e.rounds.entries())
      if (i > 0) for (const d of round) for (const one of d.entries) expect(e.rounds[i - 1]?.some((b) => b.entries[b.winner].name === one.name)).toBe(true);
    expect(purseOf(e)).toBe(COMPANY[0].purse[2]);
  });

  it('sends home whoever leaves too soon, for nothing', () => {
    const e = night(0, 3, -0.4);
    expect(e.ended).toBe('out');
    expect(e.rounds).toHaveLength(1);
    expect(purseOf(e)).toBe(0);
  });

  it('is there to be won by a good thumb, and harder the better the company', () => {
    const rounds = (company: number, delay: number): number => {
      let sum = 0;
      for (let seed = 1; seed <= 16; seed++) {
        const e = night(company, seed, delay);
        sum += e.ended === 'won' ? 3 : e.rounds.length - 1;
      }
      return sum / 16;
    };
    // Off the line about 0.16 s after the green: somebody who has understood the lights, but no more.
    const [easy, medium, hard] = [rounds(0, 0.05), rounds(1, 0.05), rounds(2, 0.05)];
    const sharp = rounds(2, -0.08);
    const green = rounds(0, 0.22);
    if (process.env['DRIVE_REPORT'] === '1') console.log('rounds won', { easy, medium, hard, sharp, green });
    expect(easy).toBeGreaterThan(medium);
    expect(medium).toBeGreaterThan(hard);
    expect(sharp).toBeGreaterThan(1.5);
    // Who only ever goes on the green light still beats somebody now and then.
    expect(green).toBeGreaterThan(0.1);
    expect(green).toBeLessThan(easy);
  });
});

describe('the drag book', () => {
  it('keeps the quickest pass with each kind of power, and the quickest thumb', () => {
    const book = createDragBook();
    expect(book.pass('nitro', 0.2, { time: 2.7, speed: 20, carId: 'skitter' })).toBe(true);
    expect(book.pass('nitro', 0.1, { time: 2.8, speed: 21, carId: 'needle' })).toBe(false);
    expect(book.pass('electric', 0.3, { time: 3.2, speed: 15, carId: 'needle' })).toBe(true);
    book.win(0);
    const again = createDragBook();
    again.load(JSON.parse(JSON.stringify(book.dump())));
    expect(again.dump()).toEqual(book.dump());
    expect(again.reaction).toBe(0.1);
    expect(again.best.nitro?.carId).toBe('skitter');
    expect(again.won).toEqual([1, 0, 0]);
  });

  it('refuses nonsense and keeps what it had', () => {
    const book = createDragBook();
    book.win(1);
    expect(() => book.load({ won: [1, -3, 'x'] })).toThrow();
    expect(book.won).toEqual([0, 1, 0]);
    book.load({});
    expect(book.won).toEqual([0, 0, 0]);
  });
});
