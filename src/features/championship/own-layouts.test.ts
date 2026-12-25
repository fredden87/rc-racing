import { describe, expect, it } from 'vitest';
import { createEventBus, FIXED_DT } from '@/shared';
import { CARS, isRoadCar } from '@/features/cars';
import { CarReset, createField, createSession } from '@/features/race';
import { buildTrack, drawLayout, survey, TRACKS } from '@/features/tracks';

// A layout without faults has to be one that a field can race on, whatever the ground.

describe.each(TRACKS.map((t, i) => [t.id, i] as const))('a layout drawn on the ground of %s', (ground, i) => {
  it('is raced by a whole field without anybody getting lost', () => {
    const { def, faults } = survey(drawLayout(`own-${i + 1}`, 'Test', ground, 40 + i));
    expect(faults).toEqual([]);
    const track = buildTrack(def);
    const bus = createEventBus();
    let calls = 0;
    bus.on(CarReset, () => calls++);
    const cars = CARS.filter((c) => !isRoadCar(c));
    const session = createSession(
      {
        mode: 'quick', trackId: def.id, time: 'noon', limit: { kind: 'laps', laps: 3 }, start: 'grid', difficulty: i % 2 ? 'hard' : 'medium', seed: 11 + i,
        assists: { steering: 0.5, stability: 0.5 },
        entries: createField(def, null, 5, 11 + i, { openClass: true }).map((e, n) => ({ ...e, carId: cars[n % cars.length]?.id ?? e.carId })),
      },
      bus,
      null,
      track,
    );
    for (let t = 0; t < 240 && session.phase !== 'finished'; t += FIXED_DT) session.step(FIXED_DT);
    if (process.env['DRIVE_REPORT'] === '1') console.log(ground, track.center.length.toFixed(0), 'calls', calls, session.competitors.map((c) => `${c.lap}:${c.bestLap?.toFixed(1)}`).join(' '));
    for (const c of session.competitors) {
      expect(c.lap).toBe(3);
      expect(track.center.length / (c.bestLap ?? Infinity)).toBeGreaterThan(3.5);
    }
    // Two a car would be a bad day on a real track too.
    expect(calls).toBeLessThanOrEqual(8);
  }, 60000);
});
