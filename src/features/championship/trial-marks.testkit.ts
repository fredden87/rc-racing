import { describe, expect, it } from 'vitest';
import { createEventBus, FIXED_DT } from '@/shared';
import type { Difficulty } from '@/features/ai-drivers';
import { CARS, carById, defaultSetup, isRoadCar } from '@/features/cars';
import type { PowerType } from '@/features/powertrain';
import { bestTire, createSession } from '@/features/race';
import { marksOf, quickestCars } from '@/features/time-trial';
import type { Track } from '@/features/tracks';
import { buildTrack, TRACKS } from '@/features/tracks';

// The times on the club's lap board have to stay what the drivers really lap, whatever is tuned.

const REPORT = process.env['DRIVE_REPORT'] === '1';

const bestLap = (track: Track, carId: string, power: PowerType, difficulty: Difficulty): number => {
  const spec = carById(carId);
  const s = createSession(
    {
      mode: 'practice', trackId: track.def.id, time: 'noon', limit: { kind: 'open' }, start: 'grid', difficulty, seed: 5,
      assists: { steering: 0.5, stability: 0.5 },
      entries: [{ name: 'Driver', driver: 'ai', carId, power, setup: { ...defaultSetup(spec), tire: bestTire(track.def) }, look: { livery: spec.liveries[0]?.id ?? '', custom: null, number: 1 }, skill: 0.6 }],
    },
    createEventBus(),
    null,
    track,
  );
  for (let i = 0; i < 90 / FIXED_DT; i++) s.step(FIXED_DT);
  return s.competitors[0]?.bestLap ?? Infinity;
};

/** Split by power type, as files run side by side. */
export const trialMarkTests = (power: PowerType): void => {
  describe.each(TRACKS.map((t) => [t.id, t] as const))('the lap board of %s', (id, def) => {
  it(`is honest for ${power}`, () => {
    const track = buildTrack(def);
    const [newcomer, regular, record] = marksOf(id, power).map((m) => m.time) as [number, number, number];
    const easy = bestLap(track, 'skitter', power, 'easy');
    const medium = bestLap(track, 'skitter', power, 'medium');
    const kit = bestLap(track, 'skitter', power, 'hard');
    const laps = CARS.map((c) => ({ id: c.id, time: bestLap(track, c.id, power, 'hard') })).sort((a, b) => a.time - b.time);
    const fleet = laps[0]?.time ?? 0;
    // The race screen names these two; the first holds the record.
    const named = quickestCars(def, power);
    expect(marksOf(id, power).find((m) => m.id === 'record')?.carId).toBe(named[0]);
    expect(new Set(named).size).toBe(2);
    // Within a percent of the best, or next in line where one car is well ahead.
    const near = Math.max(fleet * 1.01, laps[1]?.time ?? 0);
    for (const car of named) expect(laps.find((l) => l.id === car)?.time, car).toBeLessThanOrEqual(near);
    if (REPORT) console.log(id.padEnd(13), power.padEnd(9), 'easy', easy.toFixed(2), newcomer, 'medium', medium.toFixed(2), regular, 'kit car', kit.toFixed(2), 'fleet', fleet.toFixed(2), record, laps.map((l) => `${l.id} ${l.time.toFixed(2)}`).join(', '));
    expect(newcomer / easy).toBeGreaterThan(0.98);
    expect(newcomer / easy).toBeLessThan(1.07);
    expect(regular / medium).toBeGreaterThan(0.98);
    expect(regular / medium).toBeLessThan(1.05);
    // Out of reach for the car everybody starts with, unless driven better than the finalists do; not for the best of the garage.
    expect(record).toBeLessThanOrEqual(kit * 1.002);
    expect(record).toBeGreaterThan(fleet);
    // Every kind of ground has its own cars: low ones lead on asphalt and carpet, and nowhere else.
    const lead = carById(laps[0]?.id ?? '');
    const smooth = def.surface === 'carpet' || def.surface === 'asphalt';
    if (smooth && def.nodes.every((n) => !n.surface)) expect(isRoadCar(lead), lead.id).toBe(true);
    else if (!smooth) expect(isRoadCar(lead), lead.id).toBe(false);
  });
});
};
