import { describe, expect, it } from 'vitest';
import { carById, CARS, defaultSetup } from '@/features/cars';
import type { ResultRow } from '@/features/race';
import { marksOf, newlyBeaten } from '@/features/time-trial';
import { markAwards, prizeAward, raceAwards, trialAward } from './awards';
import { nextGoal, PARTS } from './index';
import { createWallet, STARTING_CREDITS } from './wallet';
import type { LineItem } from './index';

const wallet = () => {
  const paid: LineItem[] = [];
  let changes = 0;
  const w = createWallet({ paid: (items) => paid.push(...items), changed: () => changes++ });
  return { ...w, paid, changes: () => changes };
};

const row = (place: number, isPlayer: boolean, over: Partial<ResultRow> = {}): ResultRow => ({
  index: place - 1,
  name: isPlayer ? 'You' : `Driver ${place}`,
  isPlayer,
  place,
  time: 120 + place,
  laps: 6,
  bestLap: 19 + place,
  stops: 0,
  penalty: 0,
  lapLog: [],
  ...over,
});
const total = (items: readonly LineItem[]): number => items.reduce((s, i) => s + i.amount, 0);
const outcome = (results: ResultRow[], over: Partial<Parameters<typeof raceAwards>[0]> = {}) =>
  raceAwards({ config: { difficulty: 'easy', start: 'grid' }, results, resets: 0, newTrack: false, trackName: 'Foxhole', ...over });

describe('progression', () => {
  it('starts with 300 credits and the starter car', () => {
    const { service } = wallet();
    expect(service.credits).toBe(STARTING_CREDITS);
    expect(service.ownsCar('skitter')).toBe(true);
    expect(service.ownsCar('quadrel')).toBe(false);
    expect(service.ownsLivery('skitter', 'tangerine')).toBe(true);
    expect(service.ownsLivery('skitter', 'lagoon')).toBe(false);
  });

  it('allows the kit setup and the car’s own tyre, and nothing else without parts', () => {
    const { service } = wallet();
    const kit = defaultSetup(carById('skitter'));
    expect(service.allows('skitter', kit)).toBe(true);
    expect(service.allows('skitter', { ...kit, tire: 'slick' })).toBe(false);
    expect(service.allows('skitter', { ...kit, gearing: 0.5 })).toBe(false);
    expect(service.allows('skitter', { ...kit, rideHeight: -1 })).toBe(false);
  });

  it('sells once, and only what can be paid for', () => {
    const w = wallet();
    const { service } = w;
    expect(service.buyCar('quadrel')).toBe(false);
    expect(service.credits).toBe(STARTING_CREDITS);
    const slick = PARTS.find((p) => p.id === 'tires-slick');
    expect(service.buyPart('tires-slick')).toBe(true);
    expect(service.buyPart('tires-slick')).toBe(false);
    expect(service.credits).toBe(STARTING_CREDITS - (slick?.price ?? 0));
    expect(service.allows('skitter', { ...defaultSetup(carById('skitter')), tire: 'slick' })).toBe(true);
    service.award(5000, 'sponsor');
    expect(service.buyCar('quadrel')).toBe(true);
    expect(service.buyLivery('quadrel', 'glacier')).toBe(true);
    expect(service.ownsLivery('quadrel', 'glacier')).toBe(true);
    expect(w.changes()).toBeGreaterThan(0);
  });

  it('pays more for winning, for harder opponents and for clean races', () => {
    const win = outcome([row(1, true), row(2, false), row(3, false)]);
    const last = outcome([row(1, false), row(2, false), row(3, true)]);
    expect(total(win)).toBeGreaterThan(total(last));
    expect(win.map((i) => i.label)).toContain('Fastest lap of the race');
    const hard = outcome([row(1, true), row(2, false), row(3, false)], { config: { difficulty: 'hard', start: 'grid' } });
    expect(total(hard)).toBeGreaterThan(total(win));
    const messy = outcome([row(1, true, { penalty: 10 }), row(2, false), row(3, false)], { resets: 2 });
    expect(total(messy)).toBeLessThan(total(win));
    // Overtaken by the end of the race: paid for the place and the laps, without the extras.
    expect(outcome([row(1, false), row(2, true, { time: null, laps: 2 })])).toEqual([
      { label: 'Classified 2nd of 2', amount: 21 },
      { label: '2 laps completed', amount: 12 },
    ]);
    expect(outcome([row(1, false), row(2, true, { time: null, laps: 0 })])).toEqual([]);
  });

  it('pays little for a qualifying heat', () => {
    const items = outcome([row(1, true), row(2, false)], { config: { difficulty: 'hard', start: 'staggered' } });
    expect(total(items)).toBe(36 + 60);
  });

  it('pays the series prize only to a place that earns one', () => {
    expect(prizeAward('Club Cup', 2, 500)).toEqual({ label: 'Club Cup: 2nd overall', amount: 500 });
    expect(prizeAward('Club Cup', 5, 0)).toBeNull();
  });

  it('pays for a trial record only when it is one', () => {
    expect(trialAward(20, null)?.amount).toBe(40);
    expect(trialAward(19, 20)?.amount).toBe(80);
    expect(trialAward(21, 20)).toBeNull();
    // One very good first lap clears the whole lap board.
    expect(markAwards(newlyBeaten(marksOf('foxhole', 'electric'), 15, null)).map((l) => l.amount)).toEqual([100, 250, 600]);
  });

  it('saves and restores, and rejects nonsense without changing anything', () => {
    const a = wallet();
    a.service.award(1000, 'x');
    a.service.buyPart('gear-set');
    expect(a.visit('foxhole')).toBe(true);
    const data: unknown = JSON.parse(JSON.stringify(a.section.dump()));
    const b = wallet();
    b.section.load(data);
    expect(b.service.credits).toBe(a.service.credits);
    expect(b.service.ownsPart('gear-set')).toBe(true);
    expect(b.visit('foxhole')).toBe(false);
    for (const bad of [null, 4, {}, { credits: -1, cars: [], liveries: [], parts: [], tracks: [] }, { credits: 10, cars: 'all', liveries: [], parts: [], tracks: [] }])
      expect(() => b.section.load(bad)).toThrow();
    expect(b.service.credits).toBe(a.service.credits);
    b.section.reset();
    expect(b.service.credits).toBe(STARTING_CREDITS);
  });

  it('names a car worth saving for', () => {
    const with_ = (credits: number, owned: readonly string[]): ReturnType<typeof nextGoal> => nextGoal({ credits, ownsCar: (id) => owned.includes(id) });
    expect(with_(1910, ['skitter'])).toMatchObject({ car: { id: 'quadrel' }, missing: 290 });
    // In reach: the best of those, not the cheapest.
    expect(with_(3000, ['skitter'])).toMatchObject({ car: { id: 'thunderbox' }, missing: 0 });
    expect(with_(9000, CARS.map((c) => c.id))).toBeNull();
  });
});
