import { describe, expect, it } from 'vitest';
import { carById, defaultSetup } from '@/features/cars';
import type { EntryConfig, Session } from '@/features/race';
import { freshTire } from '@/features/race';
import type { TireId } from '@/features/surfaces';
import { entry, race, REPORT, run, trackFor } from './race.testkit';

// The weather turns during a race. The sun comes out over a soaked track: every lap is quicker than the last, and the tyres for the start are not those for the end.

/** Lap times of cars alone on a drying track, one per tyre. */
const lapsOn = (id: string, tire: TireId): readonly number[] => {
  const track = trackFor(id);
  const e: EntryConfig = { ...entry(track, 'quadrel', 'electric', 2), setup: { ...defaultSetup(carById('quadrel')), tire } };
  const s = race(track, [e], { kind: 'time', seconds: 240 }, 'medium', 21, 'drying');
  run(s, 300);
  return s.competitors[0]?.lapTimes.slice(1) ?? [];
};
const mean = (laps: readonly number[]): number => laps.reduce((a, b) => a + b, 0) / laps.length;

describe('a race on a drying track', () => {
  it('gets quicker from soaked to dry', () => {
    const track = trackFor('foxhole');
    const s = race(track, [0, 1].map((i) => entry(track, 'skitter', i ? 'nitro' : 'electric', i)), { kind: 'time', seconds: 60 }, 'medium', 21, 'drying');
    expect(s.wetness).toBe(1);
    run(s, 30);
    expect(s.wetness).toBeGreaterThan(0.3);
    expect(s.wetness).toBeLessThan(0.7);
    run(s, 60);
    expect(s.wetness).toBe(0);
    // Dry is dry: the same grip as if it had never rained.
    const never = race(track, [entry(track, 'skitter', 'electric')], { kind: 'time', seconds: 60 });
    expect(s.competitors[0]?.car.params.tires.table).toEqual(never.competitors[0]?.car.params.tires.table);
  });

  it('dries where the cars drive, and stays slippery beside it', () => {
    const track = trackFor('lanternfield');
    const s = race(track, [0, 1, 2, 3].map((i) => entry(track, 'quadrel', 'electric', i)), { kind: 'time', seconds: 120 }, 'medium', 21, 'drying');
    /** Grip on all surfaces together of a car on the line against one beside it at the same moment, on average. */
    const advantage = (seconds: number): number => {
      let sum = 0;
      let pairs = 0;
      for (let i = 0; i < seconds * 240; i++) {
        s.step(1 / 240);
        const at = s.competitors.map((c) => ({
          away: Math.abs(c.offset - track.racing.offsetAt(c.s)),
          grip: c.car.params.tires.table.reduce((x, y) => x + y, 0),
        }));
        for (const on of at) {
          for (const off of at) {
            if (on.away > 0.2 || off.away < 0.8) continue;
            sum += on.grip / off.grip;
            pairs++;
          }
        }
      }
      expect(pairs).toBeGreaterThan(50);
      return sum / pairs;
    };
    // The rain has just stopped: water everywhere. Halfway there is a dry line, and in the end no difference is left.
    const start = advantage(12);
    run(s, 40);
    const halfway = advantage(25);
    run(s, 50);
    expect(s.wetness).toBe(0);
    const end = advantage(25);
    if (REPORT) console.log('on the line against beside it', start, halfway, end);
    expect(halfway).toBeGreaterThan(1.05);
    expect(halfway).toBeGreaterThan(start);
    expect(end).toBeCloseTo(1, 5);
  });

  it('starts on blocks and ends on slicks where there is tarmac', () => {
    const [block, slick] = [lapsOn('lanternfield', 'block'), lapsOn('lanternfield', 'slick')];
    if (REPORT) console.log('drying, block', block.map((t) => t.toFixed(1)).join(' '), '| slick', slick.map((t) => t.toFixed(1)).join(' '));
    expect(mean(block.slice(0, 2))).toBeLessThan(mean(slick.slice(0, 2)));
    expect(mean(slick.slice(-2))).toBeLessThan(mean(block.slice(-2)));
    expect(mean(slick.slice(-2))).toBeLessThan(mean(slick.slice(0, 2)) * 0.95);
  });

  it('lets the crew change tyres at a stop, when that is worth it', () => {
    const { def } = trackFor('lanternfield');
    expect(freshTire(def, 'block', 0.1, 200)).toBe('slick');
    // Too late, nothing to gain, or still too wet.
    expect(freshTire(def, 'block', 0.1, 20)).toBeNull();
    expect(freshTire(def, 'slick', 0, 200)).toBeNull();
    expect(freshTire(def, 'block', 1, 200)).toBeNull();

    /** A pack that is empty halfway brings the car in. Returns the seconds it stood in the box. */
    const stopIn = (tire: TireId): { s: Session; stood: number } => {
      const track = trackFor('lanternfield');
      const s = race(track, [{ ...entry(track, 'quadrel', 'electric', 2), setup: { ...defaultSetup(carById('quadrel')), tire } }], { kind: 'time', seconds: 240 }, 'medium', 21, 'drying');
      run(s, 160);
      const car = s.competitors[0];
      if (car) car.car.powertrain.state.energy = 0.1;
      let stood = 0;
      for (let i = 0; i < 60 * 240 && car?.pit.stops === 0; i++) {
        s.step(1 / 240);
        if (car.pit.servicing) stood += 1 / 240;
      }
      return { s, stood };
    };
    const [changed, kept] = [stopIn('block'), stopIn('slick')];
    expect(changed.s.competitors[0]).toMatchObject({ tire: 'slick', fitting: null });
    expect(kept.s.competitors[0]?.tire).toBe('slick');
    expect(changed.stood - kept.stood).toBeCloseTo(2.6, 1);
    for (const { s } of [changed, kept]) run(s, 90);
    expect(changed.s.competitors[0]?.car.params.tires.table).toEqual(kept.s.competitors[0]?.car.params.tires.table);
  });

  it('brings a full field home', () => {
    const track = trackFor('foxhole');
    const field = [0, 1, 2, 3, 4, 5].map((i) => entry(track, 'skitter', i % 2 ? 'nitro' : 'electric', i));
    const s = race(track, field, { kind: 'laps', laps: 4 }, 'medium', 21, 'drying');
    run(s, 220);
    expect(s.competitors.every((c) => c.finished)).toBe(true);
    expect(s.competitors.reduce((sum, c) => sum + c.resets, 0)).toBeLessThanOrEqual(4);
  });

  it('starts dry and ends soaked when a shower comes', () => {
    const track = trackFor('foxhole');
    const s = race(track, [0, 1, 2, 3].map((i) => entry(track, 'skitter', i % 2 ? 'nitro' : 'electric', i)), { kind: 'time', seconds: 120 }, 'medium', 21, 'shower');
    run(s, 30);
    expect([s.wetness, s.rain]).toEqual([0, 0]);
    let first = 0;
    for (let i = 0; i < 60 * 240 && s.wetness === 0; i++) {
      s.step(1 / 240);
      if (s.rain > 0) first ||= s.time;
    }
    // Drops fall before the ground is wet.
    expect(first).toBeGreaterThan(30);
    expect(first).toBeLessThan(s.time);
    run(s, 140);
    expect(s.wetness).toBe(1);
    // A replay asks for the weather of the moment it shows.
    expect(s.weatherAt(20)).toEqual({ wetness: 0, rain: 0 });
    expect(s.weatherAt(60).wetness).toBeLessThan(s.weatherAt(70).wetness);
    expect(s.competitors.every((c) => c.finished)).toBe(true);
    for (const c of s.competitors) expect(c.lapTimes.at(-1)).toBeGreaterThan(c.bestLap ?? Infinity);
  });
});
