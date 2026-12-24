import { describe, expect, it } from 'vitest';
import { createEventBus, FIXED_DT, formatTime } from '@/shared';
import type { Difficulty } from '@/features/ai-drivers';
import { CARS, carById, defaultSetup } from '@/features/cars';
import type { PowerType } from '@/features/powertrain';
import type { EntryConfig, RaceLimit, Session, SessionConfig } from '@/features/race';
import { bestTire, createSession, PitService } from '@/features/race';
import type { Track } from '@/features/tracks';
import { buildTrack, TRACKS } from '@/features/tracks';

// Whole races with AI drivers only. They live here because the drivers' own slice may not know the race.

const REPORT = process.env['DRIVE_REPORT'] === '1';
const built = new Map<string, Track>();
const trackFor = (id: string): Track => {
  let t = built.get(id);
  if (!t) {
    const def = TRACKS.find((x) => x.id === id);
    if (!def) throw new Error(`unknown track ${id}`);
    t = buildTrack(def);
    built.set(id, t);
  }
  return t;
};

const entry = (track: Track, carId: string, power: PowerType, i = 0): EntryConfig => {
  const spec = carById(carId);
  return {
    name: `Driver ${i}`,
    driver: 'ai',
    carId,
    power,
    setup: { ...defaultSetup(spec), tire: bestTire(track.def) },
    look: { livery: spec.liveries[0]?.id ?? '', custom: null, number: i },
    skill: 0.3 + i * 0.12,
  };
};

const race = (track: Track, entries: EntryConfig[], limit: RaceLimit, difficulty: Difficulty = 'medium', seed = 21): Session => {
  const config: SessionConfig = {
    mode: 'quick',
    trackId: track.def.id,
    time: 'noon',
    limit,
    start: 'grid',
    difficulty,
    seed,
    assists: { steering: 0.5, stability: 0.5 },
    entries,
  };
  return createSession(config, createEventBus(), null, track);
};

const run = (s: Session, seconds: number): void => {
  const steps = Math.round(seconds / FIXED_DT);
  for (let i = 0; i < steps && s.phase !== 'finished'; i++) s.step(FIXED_DT);
};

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

  it('spreads the newcomers out, so there is somebody to race at every level', () => {
    const track = trackFor(id);
    const s = race(track, [0, 1, 2, 3, 4].map((i) => entry(track, 'skitter', i % 2 ? 'nitro' : 'electric', i)), { kind: 'time', seconds: 150 }, 'easy');
    run(s, 230);
    const best = s.competitors.map((c) => c.bestLap ?? Infinity);
    if (REPORT) console.log(id.padEnd(14), 'newcomers', best.map((t) => t.toFixed(1)).join(' '), 'marshals', s.competitors.map((c) => c.resets).join(' '));
    // The weakest first. They used to lap within a few percent of each other, far ahead of any beginner.
    const quickest = Math.min(...best);
    expect((best[0] ?? 0) / quickest).toBeGreaterThan(1.2);
    expect((best[0] ?? 0) / quickest).toBeLessThan(1.5);
    expect((best[2] ?? 0) / quickest).toBeGreaterThan(1.06);
    expect(s.competitors.reduce((sum, c) => sum + c.resets, 0)).toBeLessThanOrEqual(2);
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

  it('lets the better driver through from the back of the grid', () => {
    const track = trackFor('foxhole');
    const places = [5, 6, 7, 8, 9, 10].map((seed) => {
      const entries = Array.from({ length: 6 }, (_, i) => ({ ...entry(track, 'quadrel', 'electric', i), skill: i === 5 ? 2 : 0.2 }));
      const s = race(track, entries, { kind: 'time', seconds: 300 }, 'medium', seed);
      run(s, 420);
      return s.results().find((r) => r.index === 5)?.place ?? 6;
    });
    if (REPORT) console.log('from the back', places.join(' '));
    // Before drivers pushed to get past, it came third or worse on average.
    expect(places.reduce((a, b) => a + b, 0) / places.length).toBeLessThanOrEqual(2.5);
  }, 60_000);
});
