import { describe, expect, it } from 'vitest';
import { carById, CARS, defaultSetup } from '@/features/cars';
import type { PowerType } from '@/features/powertrain';
import type { RaceLimit } from '@/features/race';
import { bestTire, bestTune, createField, expectedStops, suits } from '@/features/race';
import { entry, race, REPORT, run, trackFor } from './race.testkit';

// Finalists set their motors up for the length of the race. That has to help them, and both kinds of car about as much.

const minutes = (n: number): RaceLimit => ({ kind: 'time', seconds: n * 60 });

/** Mean lap over the garage and several tracks, each car alone, without the standing lap. */
const pace = (power: PowerType, limit: RaceLimit, tuned: boolean, tracks: readonly string[]): { lap: number; faded: number } => {
  let sum = 0;
  let count = 0;
  let faded = 0;
  for (const id of tracks)
    for (const spec of CARS) {
      const track = trackFor(id);
      if (!suits(spec, track.def)) continue;
      const plain = { ...entry(track, spec.id, power), skill: 0.6 };
      const timing = tuned ? bestTune(plain, track.def, limit, 'hard') : 0;
      const dare = { ...plain, setup: { ...plain.setup, timing, needle: timing } };
      const s = race(track, [dare], limit, 'hard');
      const [me] = s.competitors;
      if (!me) throw new Error('no driver');
      const end = limit.kind === 'time' ? limit.seconds : 0;
      for (let t = 0; t < end; t += 1) {
        run(s, 1);
        if (me.car.powertrain.state.derate > 0) faded += 1;
      }
      run(s, 60);
      sum += me.lapTimes.slice(1).reduce((a, b) => a + b, 0) / (me.lapTimes.length - 1);
      count++;
    }
  return { lap: sum / count, faded };
};

describe('a field that tunes its motors', () => {
  it('goes further the harder the field and the shorter the race', () => {
    const { def } = trackFor('foxhole');
    const tunes = (limit: RaceLimit, difficulty: 'easy' | 'medium' | 'hard'): number[] =>
      createField(def, null, 5, 1, { tuned: { limit, difficulty } }).map(({ power, setup }) => (power === 'nitro' ? setup.needle : setup.timing));
    expect(tunes(minutes(2), 'hard')).toEqual([1, 1, 1, 1, 1]);
    expect(tunes(minutes(2), 'medium')).toEqual([0.5, 0.5, 0.5, 0.5, 0.5]);
    expect(tunes(minutes(2), 'easy')).toEqual([0, 0, 0, 0, 0]);
    expect(tunes(minutes(10), 'hard')).toEqual([0, 0, 0, 0, 0]);
    expect(createField(def, null, 1, 1)[0]?.setup.timing).toBe(0);
  });

  it('leaves the timing alone where the pack would not last', () => {
    // Five minutes at Cordage Quay are all a pack has, and changing it costs eleven seconds. An engine burns less when lean.
    const { def } = trackFor('quayside');
    const ride = (power: PowerType) => ({ carId: 'quadrel', power, setup: { ...defaultSetup(carById('quadrel')), tire: bestTire(def) } });
    expect(bestTune(ride('electric'), def, minutes(5), 'hard')).toBe(0);
    expect(bestTune(ride('nitro'), def, minutes(5), 'hard')).toBe(0.5);
    expect(bestTune(ride('electric'), def, minutes(2), 'hard')).toBe(1);
    expect(expectedStops(ride('electric'), def, minutes(5), 'hard')).toBe(0);
  });

  // Over five minutes there is little to win. One jump taken another way is worth a few tenths of a percent; a needless stop, half a percent.
  it.each([
    [2, ['foxhole', 'quayside', 'touchline'], 0],
    [5, ['foxhole', 'quayside'], -0.003],
  ] as const)('loses nothing by it over %i minutes, with either kind of power', (length, tracks, least) => {
    const gain = (power: PowerType): number => {
      const kit = pace(power, minutes(length), false, tracks);
      const tuned = pace(power, minutes(length), true, tracks);
      if (REPORT) console.log(length, 'min', power, kit, tuned, `${((1 - tuned.lap / kit.lap) * 100).toFixed(2)}%`);
      expect(tuned.faded).toBeLessThan(10);
      return 1 - tuned.lap / kit.lap;
    };
    const [electric, nitro] = [gain('electric'), gain('nitro')];
    expect(electric).toBeGreaterThan(least);
    expect(nitro).toBeGreaterThan(least);
    expect(Math.abs(electric - nitro)).toBeLessThan(0.015);
  }, 60_000);
});
