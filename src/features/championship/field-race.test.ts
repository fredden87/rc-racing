import { describe, expect, it } from 'vitest';
import { createEventBus, FIXED_DT, formatTime } from '@/shared';
import type { Difficulty } from '@/features/ai-drivers';
import { CARS } from '@/features/cars';
import { createSession, PitService } from '@/features/race';
import { TRACKS } from '@/features/tracks';
import { entry, race, REPORT, run, trackFor } from './race.testkit';

// Whole races with AI drivers only. They live here because the drivers' own slice may not know the race.

describe.each(TRACKS.map((t) => t.id))('on %s', (id) => {
  it.each(CARS.flatMap((c) => (['electric', 'nitro'] as const).map((power) => [c.id, power] as const)))(
    '%s %s drives three laps alone',
    (carId, power) => {
      const track = trackFor(id);
      const s = race(track, [entry(track, carId, power, 3)], { kind: 'laps', laps: 3 });
      run(s, 180);
      const car = s.competitors[0];
      if (REPORT)
        console.log(id.padEnd(14), carId.padEnd(11), power.padEnd(9), car?.lapTimes.map((t) => formatTime(t, 2)).join(' '), 'resets', car?.resets);
      expect(car?.lap).toBe(3);
      expect(car?.resets).toBeLessThanOrEqual(1);
    },
  );

  it.each(['medium', 'hard'] as const)('leaves the marshals almost nothing to do in a %s field', (difficulty) => {
    const track = trackFor(id);
    const entries = CARS.map((c, i) => entry(track, c.id, i % 2 ? 'nitro' : 'electric', i));
    const s = race(track, entries, { kind: 'laps', laps: 4 }, difficulty);
    run(s, 240);
    const resets = s.competitors.map((c) => c.resets);
    if (REPORT) console.log(id.padEnd(14), 'marshals', difficulty, resets.join(' '));
    expect(resets.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(2);
  });

  it('gets a field of six to the flag', () => {
    const track = trackFor(id);
    const entries = [0, 1, 2, 3, 4, 5].map((i) => entry(track, i < 3 ? 'quadrel' : 'haulaway', i % 2 ? 'nitro' : 'electric', i));
    const s = race(track, entries, { kind: 'laps', laps: 3 }, 'hard');
    run(s, 240);
    if (REPORT)
      console.log(id.padEnd(14), 'field', s.competitors.map((c) => `${formatTime(c.bestLap, 2)}/${c.resets}`).join(' '));
    expect(s.phase).toBe('finished');
    for (const c of s.competitors) {
      expect(c.finished).toBe(true);
      expect(c.resets).toBeLessThanOrEqual(3);
    }
  });
});

describe('strategy', () => {
  it('calls at the pits in a long race and does not run dry', () => {
    const track = trackFor('foxhole');
    const bus = createEventBus();
    const entries = [entry(track, 'quadrel', 'nitro', 0), entry(track, 'quadrel', 'electric', 1)];
    const s = createSession(
      { mode: 'quick', trackId: 'foxhole', time: 'noon', limit: { kind: 'time', seconds: 600 }, start: 'grid', difficulty: 'hard', seed: 4, assists: { steering: 0.5, stability: 0.5 }, entries },
      bus,
      null,
      track,
    );
    const stops = [0, 0];
    bus.on(PitService, (e) => {
      if (e.state === 'done') stops[e.index] = (stops[e.index] ?? 0) + 1;
    });
    const lowest = [1, 1];
    for (let i = 0; i < 690 / FIXED_DT && s.phase !== 'finished'; i++) {
      s.step(FIXED_DT);
      for (const c of s.competitors) lowest[c.index] = Math.min(lowest[c.index] ?? 1, c.car.powertrain.state.energy);
    }
    if (REPORT) console.log('stops', stops, 'lowest tank', lowest, 'laps', s.competitors.map((c) => c.lap));
    expect(stops[0]).toBeGreaterThanOrEqual(1);
    // The nitro car takes on what it needs to the flag, not a full tank.
    expect(stops[0]).toBeLessThanOrEqual(2);
    expect(s.competitors[0]?.car.powertrain.state.energy).toBeLessThan(0.3);
    expect(Math.min(...lowest)).toBeGreaterThan(0);
  });

  it('comes in when it starts with little left', () => {
    const track = trackFor('foxhole');
    const s = race(track, [entry(track, 'quadrel', 'electric', 2)], { kind: 'laps', laps: 8 });
    const car = s.competitors[0];
    if (car) car.car.powertrain.state.energy = 0.14;
    run(s, 320);
    expect(car?.pit.stops).toBeGreaterThanOrEqual(1);
    expect(car?.finished).toBe(true);
  });

  it('is quicker on hard than on easy', () => {
    const track = trackFor('foxhole');
    const best = (difficulty: Difficulty): number => {
      const s = race(track, [entry(track, 'quadrel', 'electric', 3)], { kind: 'laps', laps: 3 }, difficulty);
      run(s, 180);
      return s.competitors[0]?.bestLap ?? Infinity;
    };
    const hard = best('hard');
    const easy = best('easy');
    if (REPORT) console.log('hard', hard, 'easy', easy);
    expect(hard).toBeLessThan(easy * 0.93);
  });
});
