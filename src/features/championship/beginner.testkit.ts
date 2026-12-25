import { describe, expect, it } from 'vitest';
import { createEventBus, FIXED_DT } from '@/shared';
import { CARS, carById, defaultSetup } from '@/features/cars';
import { createRamp } from '@/features/input';
import type { PowerType } from '@/features/powertrain';
import { createSession } from '@/features/race';
import type { LinePoint } from '@/features/tracks';
import { buildTrack, TRACKS } from '@/features/tracks';

// Somebody's first race in each car: default help and nothing but on/off keys. This driver looks
// a little ahead, decides twenty times a second, acts 0.2 s late and has no idea about jumps. The AI
// steers far too smoothly to notice when the cars get too hard for people.

const LATE = 4;
/** The same driver with slightly other nerves: a hair's difference early on makes another race of it. */
const NERVES = [0, 0.01, 0.02, 0.03];
const REPORT = process.env['DRIVE_REPORT'] === '1';

interface Keys {
  steer: number;
  throttle: number;
  brake: number;
}

const firstRace = (trackId: string, power: PowerType, seconds: number, nerve: number, carId: string): { laps: number; marshals: number; onRoof: number } => {
  const def = TRACKS.find((t) => t.id === trackId);
  if (!def) throw new Error(`unknown track ${trackId}`);
  const track = buildTrack(def);
  const spec = carById(carId);
  const ramp = createRamp();
  const keys: Keys = { steer: 0, throttle: 0, brake: 0 };
  const session = createSession(
    {
      mode: 'quick',
      trackId,
      time: 'noon',
      limit: { kind: 'time', seconds },
      start: 'grid',
      difficulty: 'easy',
      seed: 21,
      assists: { steering: 0.5, stability: 0.5 },
      entries: [
        { name: 'You', driver: 'player', carId: spec.id, power, setup: defaultSetup(spec), look: { livery: spec.liveries[0]?.id ?? '', custom: null, number: 7 }, skill: 0 },
      ],
    },
    createEventBus(),
    ({ input }) => {
      // The same thumbs on the wheel as in the game.
      ramp.step(FIXED_DT, { ...keys, directSteer: false, directPedals: false }, 1);
      input.steer = ramp.steer;
      input.throttle = ramp.throttle;
      input.brake = ramp.brake;
    },
    track,
  );
  const me = session.player;
  if (!me) throw new Error('no player');
  const { car } = me;
  const { center } = track;
  const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  const plans: Keys[] = [];
  let still = 0;
  let backing = 0;
  let onRoof = 0;
  for (let i = 0; i < seconds / FIXED_DT + 1200; i++) {
    if (session.phase === 'racing' && i % 12 === 0) {
      const q = car.rotation;
      const fx = 2 * (q.x * q.z + q.w * q.y);
      const fz = 1 - 2 * (q.x ** 2 + q.y ** 2);
      center.at((me.s + 0.9 + car.speed * 0.34) % center.length, p);
      const dx = p.x - car.position.x;
      const dz = p.z - car.position.z;
      const right = Math.atan2(dz * fx - dx * fz, dx * fx + dz * fz) + car.angularVelocity.y * 0.15;
      let bend = 0.02;
      for (let ahead = 0.5; ahead < 1.2 + car.speed * 0.5; ahead += 0.4) bend = Math.max(bend, Math.abs(center.at((me.s + ahead) % center.length, p).curvature));
      const pace = Math.min(13, Math.sqrt((5 + nerve) / bend));
      // Nose against the pipe and the track behind: anybody backs out of that, turning the nose round.
      if (backing === 0 && car.speed < 1.5 && Math.abs(right) > 1.6) backing = 16;
      if (backing > 0) {
        backing--;
        plans.push({ steer: -Math.sign(right), throttle: 0, brake: 1 });
      } else plans.push({ steer: Math.abs(right) < 0.09 ? 0 : Math.sign(right), throttle: car.speed < pace ? 1 : 0, brake: car.speed > pace * 1.3 ? 1 : 0 });
      if (plans.length > LATE) Object.assign(keys, plans.shift());
      if (car.upright < 0.2) onRoof += 12 * FIXED_DT;
      still = car.speed < 0.5 && me.resetting === 0 ? still + 1 : 0;
      if (still > 50) {
        still = 0;
        session.requestReset(me.index);
      }
    }
    session.step(FIXED_DT);
  }
  return { laps: me.lapTimes.length, marshals: me.resets, onRoof };
};

const mean = (runs: readonly { marshals: number }[]): number => runs.reduce((sum, r) => sum + r.marshals, 0) / runs.length;

/** The starting car, everywhere. Split by power type, as files run side by side. */
export const beginnerTests = (power: PowerType): void => {
  describe(`a beginner with a keyboard, ${power}`, () => {
    it.each(TRACKS.map((t) => t.id))('gets round %s on four wheels', (id) => {
      const runs = NERVES.map((nerve) => firstRace(id, power, 150, nerve, 'skitter'));
      for (const r of runs) {
        if (REPORT) console.log('beginner', id.padEnd(13), power.padEnd(9), JSON.stringify(r));
        expect(r.laps).toBeGreaterThanOrEqual(2);
        // Before the help in the air was fixed this was 22 to 33 s on the tracks with jumps.
        expect(r.onRoof).toBeLessThan(8);
        expect(r.marshals).toBeLessThanOrEqual(4);
      }
      // Two calls in two and a half minutes are the most a first race can bear.
      expect(mean(runs)).toBeLessThanOrEqual(2);
    });
  });
};

/** The other cars, once the credits are there: quicker and taller, so a call or two more is fair. */
export const newCarTests = (power: PowerType, trackIds: readonly string[]): void => {
  describe(`a beginner in a new car, ${power}`, () => {
    const cars = CARS.filter((c) => c.id !== 'skitter');
    it.each(trackIds)('can drive every car on %s', (id) => {
      const calls = cars.map((c) => {
        const runs = NERVES.map((nerve) => firstRace(id, power, 150, nerve, c.id));
        if (REPORT) console.log('new car', id.padEnd(13), power.padEnd(9), c.id.padEnd(11), 'calls', mean(runs), 'laps', Math.min(...runs.map((r) => r.laps)), 'roof', Math.max(...runs.map((r) => r.onRoof)).toFixed(1));
        for (const r of runs) {
          expect(r.laps, c.id).toBeGreaterThanOrEqual(2);
          expect(r.onRoof, c.id).toBeLessThan(8);
        }
        expect(mean(runs), c.id).toBeLessThanOrEqual(4);
        return { marshals: mean(runs) };
      });
      expect(mean(calls)).toBeLessThanOrEqual(1.5);
    });
  });
};
