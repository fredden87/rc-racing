import { describe, expect, it } from 'vitest';
import { createEventBus, FIXED_DT } from '@/shared';
import { CARS, defaultSetup } from '@/features/cars';
import type { PowerType } from '@/features/powertrain';
import { bestTire, createSession } from '@/features/race';
import { buildTrack, trackById } from '@/features/tracks';

// Timing and needle are a bet on the length of the race. That bet has to be a real one.

const track = buildTrack(trackById('foxhole'));
const mean = (v: readonly number[]): number => v.reduce((a, b) => a + b, 0) / v.length;

/** Mean lap of the whole garage early in a race and after eight minutes, and how long the heat cut the power of any car, s. */
const drive = (power: PowerType, tune: number): { early: number; late: number; faded: number } => {
  const runs = CARS.map((spec) => {
    const s = createSession(
      {
        mode: 'practice', trackId: track.def.id, time: 'noon', limit: { kind: 'open' }, start: 'grid', difficulty: 'hard', seed: 5,
        assists: { steering: 0.5, stability: 0.5 },
        entries: [{ name: 'Driver', driver: 'ai', carId: spec.id, power, setup: { ...defaultSetup(spec), tire: bestTire(track.def), timing: tune, needle: tune }, look: { livery: spec.liveries[0]?.id ?? '', custom: null, number: 1 }, skill: 0.6 }],
      },
      createEventBus(),
      null,
      track,
    );
    const me = s.competitors[0];
    if (!me) throw new Error('no driver');
    let early = 0;
    let faded = 0;
    for (let i = 1; i <= 480 / FIXED_DT; i++) {
      s.step(FIXED_DT);
      if (me.car.powertrain.state.derate > 0) faded += FIXED_DT;
      if (i === 120 / FIXED_DT) early = mean(me.lapTimes.slice(1));
      // Fuel and charge are another matter: this is about heat.
      if (i % (60 / FIXED_DT) === 0) me.car.powertrain.addEnergy(1);
    }
    return { early, late: mean(me.lapTimes.slice(-8)), faded };
  });
  return { early: mean(runs.map((r) => r.early)), late: mean(runs.map((r) => r.late)), faded: Math.max(...runs.map((r) => r.faded)) };
};

describe.each(['electric', 'nitro'] as const)('a greedy %s', (power) => {
  it('wins a sprint and loses a long main to the kit, which never overheats', () => {
    const kit = drive(power, 0);
    const greedy = drive(power, 1);
    if (process.env['DRIVE_REPORT'] === '1') console.log(power, kit, greedy);
    expect(kit.faded).toBe(0);
    expect(greedy.early).toBeLessThan(kit.early);
    expect(greedy.late).toBeGreaterThan(kit.late);
  }, 60000);
});
