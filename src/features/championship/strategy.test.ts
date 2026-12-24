import { describe, expect, it } from 'vitest';
import { createEventBus, FIXED_DT } from '@/shared';
import type { Difficulty } from '@/features/ai-drivers';
import { createSession, PitService } from '@/features/race';
import { entry, race, REPORT, run, trackFor } from './race.testkit';

// Pit stops and pace of the AI drivers over whole races.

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
