import { afterAll, describe, expect, it } from 'vitest';
import { createEventBus, FIXED_DT } from '@/shared';
import { carById, defaultSetup } from '@/features/cars';
import type { PowerType } from '@/features/powertrain';
import { bestTire, createSession } from '@/features/race';
import type { Track } from '@/features/tracks';
import { buildTrack, TRACKS } from '@/features/tracks';

// Nitro against electric with the same driver on an empty track. Neither may win everywhere, in lap
// time or over a distance, and neither may be hopeless anywhere.

const REPORT = process.env['DRIVE_REPORT'] === '1';
const CLASSES = ['quadrel', 'haulaway'];

interface Result {
  readonly lap: number;
  readonly short: number;
  readonly long: number;
}

const drive = (track: Track, carId: string, power: PowerType): Result => {
  const spec = carById(carId);
  const { short, long } = track.def.laps;
  const s = createSession(
    {
      mode: 'quick',
      trackId: track.def.id,
      time: 'noon',
      limit: { kind: 'laps', laps: long },
      start: 'grid',
      difficulty: 'hard',
      seed: 21,
      assists: { steering: 0.5, stability: 0.5 },
      entries: [
        {
          name: 'Driver',
          driver: 'ai',
          carId,
          power,
          setup: { ...defaultSetup(spec), tire: bestTire(spec, track.def) },
          look: { livery: spec.liveries[0]?.id ?? '', custom: null, number: 3 },
          skill: 0.8,
        },
      ],
    },
    createEventBus(),
    null,
    track,
  );
  const car = s.competitors[0];
  for (let i = 0; i < 1200 / FIXED_DT && s.phase !== 'finished'; i++) s.step(FIXED_DT);
  if (!car?.finished) throw new Error(`${carId} ${power} never finished on ${track.def.id}`);
  const total = (laps: number): number => car.lapTimes.slice(0, laps).reduce((a, b) => a + b, 0);
  return { lap: car.bestLap ?? Infinity, short: total(short), long: total(long) };
};

/** How much slower nitro is than electric, averaged over the classes: 0.02 is 2 percent. */
const gaps = new Map<string, Result>();

describe('nitro against electric', () => {
  it.each(TRACKS.map((t) => [t.id, t] as const))('is a close fight on %s', (id, def) => {
    const track = buildTrack(def);
    const sum = { lap: 0, short: 0, long: 0 };
    for (const car of CLASSES) {
      const e = drive(track, car, 'electric');
      const n = drive(track, car, 'nitro');
      sum.lap += (n.lap / e.lap - 1) / CLASSES.length;
      sum.short += (n.short / e.short - 1) / CLASSES.length;
      sum.long += (n.long / e.long - 1) / CLASSES.length;
    }
    gaps.set(id, sum);
    if (REPORT) console.log('balance', id.padEnd(13), Object.entries(sum).map(([k, v]) => `${k} ${(v * 100).toFixed(1)}%`).join('  '));
    for (const gap of Object.values(sum)) expect(Math.abs(gap)).toBeLessThan(0.07);
  }, 60_000);

  it.each(['lap', 'short', 'long'] as const)('has no power type that wins every track by %s', (key) => {
    const list = [...gaps.values()].map((g) => g[key]);
    expect(list).toHaveLength(TRACKS.length);
    expect(Math.min(...list)).toBeLessThan(0);
    expect(Math.max(...list)).toBeGreaterThan(0);
  });

  afterAll(() => gaps.clear());
});
