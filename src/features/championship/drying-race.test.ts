import { describe, expect, it } from 'vitest';
import { carById, defaultSetup } from '@/features/cars';
import type { EntryConfig } from '@/features/race';
import type { TireId } from '@/features/surfaces';
import { entry, race, REPORT, run, trackFor } from './race.testkit';

// The sun comes out over a soaked track: every lap is quicker than the last, and the tyres for the start are not those for the end.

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

  it('starts on blocks and ends on slicks where there is tarmac', () => {
    const [block, slick] = [lapsOn('lanternfield', 'block'), lapsOn('lanternfield', 'slick')];
    if (REPORT) console.log('drying, block', block.map((t) => t.toFixed(1)).join(' '), '| slick', slick.map((t) => t.toFixed(1)).join(' '));
    expect(mean(block.slice(0, 2))).toBeLessThan(mean(slick.slice(0, 2)));
    expect(mean(slick.slice(-2))).toBeLessThan(mean(block.slice(-2)));
    expect(mean(slick.slice(-2))).toBeLessThan(mean(slick.slice(0, 2)) * 0.95);
  });

  it('brings a full field home', () => {
    const track = trackFor('foxhole');
    const field = [0, 1, 2, 3, 4, 5].map((i) => entry(track, 'skitter', i % 2 ? 'nitro' : 'electric', i));
    const s = race(track, field, { kind: 'laps', laps: 4 }, 'medium', 21, 'drying');
    run(s, 220);
    expect(s.competitors.every((c) => c.finished)).toBe(true);
    expect(s.competitors.reduce((sum, c) => sum + c.resets, 0)).toBeLessThanOrEqual(4);
  });
});
