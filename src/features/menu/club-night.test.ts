import { describe, expect, it } from 'vitest';
import { carById } from '@/features/cars';
import { suits } from '@/features/race';
import { beforeTheChange } from '@/features/surfaces';
import { baseOf, snows, trackById, TRACKS, weathersOf } from '@/features/tracks';
import { clubNight, createClubBook, dayOf, lentRide, purse } from './club-night';
import { DEFAULT_CHOICES, planEvent } from './event';

const FIRST = 20_000;
const days = Array.from({ length: 240 }, (_, i) => clubNight(FIRST + i));

describe('club night', () => {
  it('is the same event for everybody on a date', () => {
    expect(clubNight(20_812)).toEqual(clubNight(20_812));
    expect(dayOf(new Date(2026, 11, 25, 0, 5))).toBe(dayOf(new Date(2026, 11, 25, 23, 55)));
    expect(dayOf(new Date(2026, 11, 26))).toBe(dayOf(new Date(2026, 11, 25)) + 1);
  });

  it('goes round all tracks and mixes the rest', () => {
    const start = Math.ceil(FIRST / TRACKS.length) * TRACKS.length;
    for (let r = 0; r < 10; r++) expect(new Set(TRACKS.map((_, i) => baseOf(clubNight(start + r * TRACKS.length + i).trackId))).size).toBe(TRACKS.length);
    for (const pick of [(n: (typeof days)[number]) => n.carId, (n: (typeof days)[number]) => n.name]) expect(new Set(days.map(pick)).size).toBeGreaterThanOrEqual(5);
    const share = (test: (n: (typeof days)[number]) => boolean): number => days.filter(test).length / days.length;
    expect(share((n) => n.power === 'nitro')).toBeGreaterThan(0.35);
    expect(share((n) => n.power === 'nitro')).toBeLessThan(0.65);
    expect(share((n) => n.trackId !== baseOf(n.trackId))).toBeGreaterThan(0.2);
    expect(share((n) => n.trackId !== baseOf(n.trackId))).toBeLessThan(0.4);
    expect(share((n) => n.weather === 'wet')).toBeGreaterThan(0.08);
    expect(share((n) => n.weather === 'wet')).toBeLessThan(0.4);
    // In the wood it either stays clear or snows, and both happen.
    const winter = days.filter((n) => snows(trackById(n.trackId))).map((n) => n.weather);
    expect(new Set(winter)).toEqual(new Set(['dry', 'shower']));
  });

  it('lends a car that suits the track and can be raced as it stands', () => {
    for (const night of days.slice(0, 60)) {
      const track = trackById(night.trackId);
      expect(suits(carById(night.carId), track)).toBe(true);
      expect(track.times).toContain(night.time);
      expect(weathersOf(track)).toContain(night.weather);
      const { first, main, handicap } = planEvent('quick', { ...DEFAULT_CHOICES, ...night }, lentRide(night, 9), { steering: 0.5, stability: 0.5 }, night.seed);
      expect(first.trackId).toBe(night.trackId);
      expect(first.weather).toBe(night.format === 'heat' ? beforeTheChange(night.weather) : night.weather);
      expect(main !== null).toBe(night.format === 'heat');
      expect(handicap === true).toBe(night.format === 'handicap');
      expect(first.entries.find((e) => e.driver === 'player')).toMatchObject({ carId: night.carId, power: night.power, look: { number: 9 } });
    }
  });

  it('pays every night once, and the difference for doing better', () => {
    const book = createClubBook();
    expect(book.best(5)).toBeNull();
    expect(book.finish(5, 3, 'easy')).toBe(purse(3, 'easy'));
    expect(book.finish(5, 4, 'easy')).toBe(0);
    expect(book.finish(5, 1, 'easy')).toBe(purse(1, 'easy') - purse(3, 'easy'));
    expect(book.finish(5, 1, 'easy')).toBe(0);
    expect(book.best(5)).toEqual({ place: 1, field: 'easy' });
    expect(book.finish(5, 1, 'hard')).toBe(purse(1, 'hard') - purse(1, 'easy'));
    expect([book.nights, book.wins]).toEqual([1, 1]);
    expect(book.finish(6, 6, 'medium')).toBe(purse(6, 'medium'));
    expect([book.nights, book.wins]).toEqual([2, 1]);
    expect(book.best(5)).toBeNull();
  });

  it('survives saving and turns bad data down', () => {
    const book = createClubBook();
    book.finish(7, 2, 'medium');
    const copy = createClubBook();
    copy.load(JSON.parse(JSON.stringify(book.dump())));
    expect(copy.best(7)).toEqual({ place: 2, field: 'medium' });
    expect(copy.finish(7, 2, 'medium')).toBe(0);
    for (const bad of [null, 4, {}, { ...(book.dump() as object), nights: 'many' }, { ...(book.dump() as object), field: 'brutal' }]) expect(() => copy.load(bad)).toThrow();
    expect(copy.nights).toBe(1);
    copy.reset();
    expect(copy.nights).toBe(0);
  });
});
