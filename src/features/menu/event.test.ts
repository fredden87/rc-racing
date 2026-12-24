import { describe, expect, it } from 'vitest';
import { createEventBus, FIXED_DT } from '@/shared';
import { carById, defaultSetup } from '@/features/cars';
import type { ResultRow } from '@/features/race';
import { createSession } from '@/features/race';
import { buildTrack, TRACKS, trackById } from '@/features/tracks';
import type { Choices, Ride } from './event';
import { betterField, DEFAULT_CHOICES, expectedStops, gapText, mainAfter, outpaced, parseChoices, planEvent, playerEntry, raceLimit, runtime } from './event';

const REPORT = process.env['DRIVE_REPORT'] === '1';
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

  it('runs a staggered heat first and grids the main by its result', () => {
    const plan = planEvent('quick', { ...choices, heat: true, opponents: 2, length: '5m' }, ride, assists, 4);
    expect(plan.first.start).toBe('staggered');
    expect(plan.first.limit).toEqual({ kind: 'time', seconds: 120 });
    expect(plan.main?.limit).toEqual({ kind: 'time', seconds: 300 });
    if (!plan.main) throw new Error('no main');
    const results = [row(2, { place: 1 }), row(0, { place: 2 }), row(1, { place: 3 })];
    const main = mainAfter(plan.first, results, plan.main);
    expect(main.entries.map((e) => e.driver)).toEqual(['player', 'ai', 'ai']);
    expect(main.start).toBe('grid');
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

  it.each(TRACKS.map((t) => [t.id, t] as const))('forecasts how long a tank and a pack last on %s', (_, def) => {
    const track = buildTrack(def);
    for (const pace of ['easy', 'medium', 'hard'] as const) {
      // One class of each kind, driven for two minutes against nobody but the clock.
      const rides = (['quadrel', 'skitter', 'thunderbox'] as const).flatMap((carId) =>
        (['nitro', 'electric'] as const).map((power) => ({ ...ride, carId, power, setup: defaultSetup(carById(carId)) })),
      );
      const plan = planEvent('practice', { ...choices, trackId: def.id }, ride, assists, 3).first;
      for (const r of rides) {
        // Each on its own: the forecast is for the best of a field, and newcomers are spread out behind theirs.
        const driver = { ...playerEntry(r), driver: 'ai' as const, skill: 0.5 };
        const session = createSession({ ...plan, difficulty: pace, entries: [driver] }, createEventBus(), null, track);
        for (let i = 0; i < 120 / FIXED_DT; i++) session.step(FIXED_DT);
        const measured = 120 / (1 - (session.competitors[0]?.car.powertrain.state.energy ?? 0));
        const ratio = runtime(r, def, pace) / measured;
        if (REPORT) console.log('runtime', def.id.padEnd(13), pace.padEnd(7), r.carId.padEnd(11), r.power.padEnd(9), (measured / 60).toFixed(1), 'min, forecast', ratio.toFixed(2));
        expect(ratio, `${pace} ${r.carId} ${r.power}`).toBeGreaterThan(0.72);
        expect(ratio, `${pace} ${r.carId} ${r.power}`).toBeLessThan(1.28);
      }
    }
  }, 60_000);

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
