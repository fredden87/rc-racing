import { describe, expect, it } from 'vitest';
import { createEventBus, FIXED_DT } from '@/shared';
import { carById, defaultSetup } from '@/features/cars';
import type { PowerType } from '@/features/powertrain';
import { bestTire, createSession, runtime } from '@/features/race';
import { buildTrack, TRACKS, weathersOf } from '@/features/tracks';
import type { Ride } from './event';
import { DEFAULT_CHOICES, planEvent, playerEntry } from './event';

const REPORT = process.env['DRIVE_REPORT'] === '1';
const ride: Ride = {
  carId: 'skitter',
  power: 'nitro',
  setup: defaultSetup(carById('skitter')),
  look: { livery: 'tangerine', custom: null, number: 7 },
};
const assists = { steering: 0.5, stability: 0.5 };

/** Split by power type, as files run side by side. */
export const forecastTests = (power: PowerType): void => {
  describe(`the forecast for ${power}`, () => {
  it.each(TRACKS.map((t) => [t.id, t] as const))('forecasts how long a tank and a pack last on %s', (_, def) => {
    const track = buildTrack(def);
    for (const pace of ['easy', 'medium', 'hard'] as const) {
      // One class of each kind, driven for two minutes against nobody but the clock.
      const rides = (['quadrel', 'skitter', 'thunderbox'] as const).map((carId) => ({ ...ride, carId, power, setup: defaultSetup(carById(carId)) }));
      const plan = planEvent('practice', { ...DEFAULT_CHOICES, trackId: def.id }, ride, assists, 3).first;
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
    if (!weathersOf(def).includes('wet')) return;
    const wet: Ride = { ...ride, carId: 'quadrel', power, setup: { ...defaultSetup(carById('quadrel')), tire: bestTire(def, 'wet') } };
    const plan = planEvent('practice', { ...DEFAULT_CHOICES, trackId: def.id, weather: 'wet' }, wet, assists, 3).first;
    const session = createSession({ ...plan, entries: [{ ...playerEntry(wet), driver: 'ai', skill: 0.5 }] }, createEventBus(), null, track);
    for (let i = 0; i < 120 / FIXED_DT; i++) session.step(FIXED_DT);
    const ratio = (runtime(wet, def, 'medium', 'wet') * (1 - (session.competitors[0]?.car.powertrain.state.energy ?? 0))) / 120;
    if (REPORT) console.log('runtime', def.id.padEnd(13), 'medium, wet', power, ratio.toFixed(2));
    expect(ratio, 'wet').toBeGreaterThan(0.8);
    expect(ratio, 'wet').toBeLessThan(1.25);
  }, 60_000);
});
};
