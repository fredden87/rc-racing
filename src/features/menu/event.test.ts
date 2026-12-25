import { describe, expect, it } from 'vitest';
import { carById, defaultSetup } from '@/features/cars';
import type { ResultRow } from '@/features/race';
import { expectedStops } from '@/features/race';
import { TRACKS, trackById } from '@/features/tracks';
import type { Choices, Ride } from './event';
import { moveUp, RUNGS } from './ladder';
import { betterField, DEFAULT_CHOICES, gapText, formatFor, mainAfter, outpaced, parseChoices, planEvent, yardEntries, raceLimit } from './event';

const ride: Ride = {
  carId: 'skitter',
  power: 'nitro',
  setup: defaultSetup(carById('skitter')),
  look: { livery: 'tangerine', custom: null, number: 7 },
};
const assists = { steering: 0.5, stability: 0.5 };
const choices: Choices = { ...DEFAULT_CHOICES, trackId: TRACKS[0]?.id ?? '' };
const row = (index: number, over: Partial<ResultRow> = {}): ResultRow => ({
  index,
  name: `D${index}`,
  isPlayer: false,
  place: index + 1,
  time: 100 + index,
  laps: 5,
  bestLap: 20,
  stops: 0,
  penalty: 0,
  lapLog: [],
  ...over,
});

describe('event planning', () => {
  it('builds a timed class race by default, player at the back', () => {
    const { first, main } = planEvent('quick', choices, ride, assists, 4);
    expect(main).toBeNull();
    expect(first.limit).toEqual({ kind: 'time', seconds: 120 });
    expect(first.start).toBe('grid');
    expect(first.entries).toHaveLength(6);
    expect(first.entries.at(-1)?.driver).toBe('player');
    expect(first.entries.every((e) => e.carId === 'skitter')).toBe(true);
  });

  it('puts a second driver on the grid in the same car and other colours, with room for four more', () => {
    for (const seed of [4, 5]) {
      const { entries } = planEvent('quick', { ...choices, guest: 'electric' }, ride, assists, seed).first;
      expect(entries).toHaveLength(6);
      expect(entries.slice(-2).map((e) => e.driver).sort()).toEqual(['guest', 'player']);
      const guest = entries.find((e) => e.driver === 'guest');
      expect(guest).toMatchObject({ carId: 'skitter', power: 'electric' });
      expect(guest?.look.livery).not.toBe(ride.look.livery);
      expect(new Set(entries.map((e) => e.look.number)).size).toBe(6);
    }
    // Two people are a race; one alone needs somebody to beat.
    expect(planEvent('quick', { ...choices, guest: 'nitro', opponents: 0 }, ride, assists, 4).first.entries).toHaveLength(2);
    expect(planEvent('quick', { ...choices, opponents: 0 }, ride, assists, 4).first.entries).toHaveLength(2);
    expect(planEvent('trial', { ...choices, guest: 'nitro' }, ride, assists, 4).first.entries).toHaveLength(1);
  });

  it('takes a friend along into the jump yard, in the car of their choice', () => {
    expect(yardEntries(choices, ride).map((e) => e.driver)).toEqual(['player']);
    const [me, friend] = yardEntries({ ...choices, guest: 'nitro', guestCar: 'thunderbox' }, ride);
    expect(me).toMatchObject({ driver: 'player', carId: ride.carId });
    expect(friend).toMatchObject({ driver: 'guest', carId: 'thunderbox', power: 'nitro' });
  });

  it('lends the second driver any car, and keeps to the same model when they do not say', () => {
    const lent = (guestCar: string | null) => planEvent('quick', { ...choices, guest: 'nitro', guestCar }, ride, assists, 4).first.entries.find((e) => e.driver === 'guest');
    expect(lent('needle')).toMatchObject({ carId: 'needle', power: 'nitro' });
    expect(carById('needle').liveries.map((l) => l.id)).toContain(lent('needle')?.look.livery);
    expect(lent(null)?.carId).toBe('skitter');
    expect(parseChoices({ guestCar: 'needle' }).guestCar).toBe('needle');
    expect(parseChoices({ guestCar: 'hovercraft' }).guestCar).toBeNull();
  });

  it('runs a staggered heat first and grids the main by its result', () => {
    const plan = planEvent('quick', { ...choices, format: 'heat', opponents: 2, length: '5m' }, ride, assists, 4);
    expect(plan.first.start).toBe('staggered');
    expect(plan.first.limit).toEqual({ kind: 'time', seconds: 120 });
    expect(plan.main?.limit).toEqual({ kind: 'time', seconds: 300 });
    if (!plan.main) throw new Error('no main');
    const results = [row(2, { place: 1 }), row(0, { place: 2 }), row(1, { place: 3 })];
    const main = mainAfter(plan.first, results, plan.main);
    expect(main.entries.map((e) => e.driver)).toEqual(['player', 'ai', 'ai']);
    expect(main.start).toBe('grid');
  });

  it('opens a meeting with the C main and lets the first two up into the next', () => {
    const { first, main, ladder } = planEvent('quick', { ...choices, format: 'ladder', difficulty: 'hard' }, ride, assists, 4);
    expect(main).toBeNull();
    expect([first, ...(ladder ?? [])].map((c) => [c.title, c.difficulty])).toEqual(RUNGS.map((r) => [r.name, r.difficulty]));
    expect(first.entries).toHaveLength(6);
    const [b, a] = ladder ?? [];
    if (!b || !a) throw new Error('no ladder');
    const me = first.entries.length - 1;
    const second = [row(1, { place: 1 }), row(me, { place: 2, isPlayer: true }), row(0, { place: 3 })];
    const up = moveUp(first, second, b);
    expect(up?.title).toBe('B main');
    expect(up?.entries).toHaveLength(6);
    expect(up?.entries.slice(-2)).toEqual([first.entries[1], first.entries[me]]);
    if (!up) throw new Error('did not move up');
    // Whoever came up with the player may come along again, and nobody is on the list twice.
    const top = moveUp(up, [row(5, { place: 1, isPlayer: true }), row(4, { place: 2 })], a);
    expect(new Set(top?.entries.map((e) => e.name)).size).toBe(6);
    expect(new Set(top?.entries.map((e) => e.look.number)).size).toBe(6);
    expect(top?.entries.at(-2)?.driver).toBe('player');
  });

  it('sends nobody up who finished third or never came round', () => {
    const { first, ladder } = planEvent('quick', { ...choices, format: 'ladder' }, ride, assists, 4);
    const next = ladder?.[0];
    if (!next) throw new Error('no ladder');
    expect(moveUp(first, [row(0), row(1), row(5, { place: 3, isPlayer: true })], next)).toBeNull();
    expect(moveUp(first, [row(0), row(5, { place: 2, isPlayer: true, laps: 0, time: null })], next)).toBeNull();
  });

  it('gives a knockout as many laps as it has cars, however many friends and club members that is', () => {
    const laps = (over: Partial<Choices>) => planEvent('quick', { ...choices, format: 'knockout', length: '10m', ...over }, ride, assists, 4).first;
    for (const first of [laps({ opponents: 5 }), laps({ opponents: 1 }), laps({ opponents: 5, guest: 'nitro' }), laps({ opponents: 0, guest: 'nitro' })]) {
      expect(first.knockout).toBe(true);
      expect(first.limit).toEqual({ kind: 'laps', laps: first.entries.length });
    }
  });

  it('plans a handicap as one main with a name, for two friends as well', () => {
    const { first, main, handicap } = planEvent('quick', { ...choices, format: 'handicap', guest: 'nitro' }, ride, assists, 4);
    expect([first.title, first.start, main, handicap]).toEqual(['Handicap', 'grid', null, true]);
    expect(parseChoices({ format: 'handicap' }).format).toBe('handicap');
  });

  it('keeps two friends in one main, and reads the format of older saves', () => {
    expect(formatFor({ format: 'ladder', guest: 'nitro' })).toBe('main');
    expect(planEvent('quick', { ...choices, format: 'ladder', guest: 'nitro' }, ride, assists, 4).ladder).toBeUndefined();
    expect(parseChoices({ heat: true }).format).toBe('heat');
    expect(parseChoices({ format: 'ladder' }).format).toBe('ladder');
    expect(parseChoices({ heat: false }).format).toBe('main');
  });

  it('races on after rain where rain can fall, with the rivals on other tyres', () => {
    const wet = planEvent('quick', { ...choices, weather: 'wet' }, ride, assists, 4).first;
    const dry = planEvent('quick', choices, ride, assists, 4).first;
    expect(wet.weather).toBe('wet');
    expect(wet.entries[0]?.setup.tire).not.toBe(dry.entries[0]?.setup.tire);
    expect(planEvent('quick', { ...choices, trackId: 'boxwood', weather: 'wet' }, ride, assists, 4).first.weather).toBe('dry');
    // The lap board and its ghosts were driven in the dry.
    expect(planEvent('trial', { ...choices, weather: 'wet' }, ride, assists, 4).first.weather).toBe('dry');
    expect(parseChoices({ trackId: 'foxhole' }).weather).toBe('dry');
  });

  it('takes a friend along to practice, but not to the lap board', () => {
    const plan = (mode: 'practice' | 'trial') => planEvent(mode, { ...choices, guest: 'nitro', guestCar: 'needle' }, ride, assists, 4);
    const { first, main } = plan('practice');
    expect(main).toBeNull();
    expect(first.limit).toEqual({ kind: 'open' });
    expect(first.entries.map((e) => [e.driver, e.carId, e.name])).toEqual([['player', ride.carId, 'Player 1'], ['guest', 'needle', 'Player 2']]);
    expect(plan('trial').first.entries).toHaveLength(1);
  });

  it('puts the player alone on an open track for trials and practice', () => {
    for (const mode of ['trial', 'practice'] as const) {
      const { first } = planEvent(mode, choices, ride, assists, 1);
      expect(first.limit).toEqual({ kind: 'open' });
      expect(first.entries).toHaveLength(1);
    }
  });

  it('counts laps from the track and expects stops only in long races', () => {
    const track = trackById(choices.trackId);
    expect(raceLimit(track, 'long')).toEqual({ kind: 'laps', laps: track.laps.long });
    for (const power of ['nitro', 'electric'] as const) {
      const r = { ...ride, power };
      expect(expectedStops(r, track, raceLimit(track, '2m'), 'medium')).toBe(0);
      expect(expectedStops(r, track, raceLimit(track, '10m'), 'medium')).toBe(1);
    }
  });

  it('writes a time for the first car on each number of laps and gaps for those behind it', () => {
    const late = row(0).time ?? 0;
    const sheet = [row(0), row(2), row(3, { laps: 4, time: late + 5 }), row(4, { laps: 4, time: late + 5.5 }), row(5, { laps: 3, time: null })];
    expect(sheet.map((r) => gapText(r, sheet))).toEqual(['1:40.000', '+2.000', '1:45.000', '+0.500', '+2 laps']);
    const lost = row(2, { time: null });
    expect(gapText(lost, [row(0), lost])).toBe('No flag');
    const parked = row(2, { time: null, laps: 0 });
    expect(gapText(parked, [parked])).toBe('DNF');
  });

  it('points the player at the field that fits', () => {
    const me = (over: Partial<ResultRow>): ResultRow[] => [row(0, { place: 2 }), row(1, { place: 3 }), row(2, { isPlayer: true, ...over })];
    expect(betterField('easy', me({ place: 1 }))).toBe('medium');
    expect(betterField('hard', me({ place: 1 }))).toBeNull();
    // A close race fits, wherever it ended.
    expect(betterField('medium', me({ place: 3, bestLap: 21.5 }))).toBeNull();
    expect(betterField('medium', me({ place: 3, bestLap: 23 }))).toBe('easy');
    expect(betterField('hard', me({ place: 3, bestLap: null, time: null }))).toBe('medium');
    expect(betterField('easy', me({ place: 3, bestLap: 30 }))).toBeNull();
    expect(betterField('easy', [row(0, { isPlayer: true })])).toBeNull();
    // Nothing gentler to offer there: that calls for practice.
    expect(outpaced(me({ place: 3, bestLap: 30 }))).toBe(true);
    expect(outpaced(me({ place: 3, bestLap: 21.5 }))).toBe(false);
    expect(outpaced([row(0, { isPlayer: true })])).toBe(false);
  });

  it('survives nonsense in saved choices', () => {
    expect(() => parseChoices(null)).toThrow();
    expect(parseChoices({ opponents: 40, length: 'forever', heat: 'yes' })).toEqual(DEFAULT_CHOICES);
  });
});
