import { clamp, createEventBus, FIXED_DT } from '@/shared';
import { defaultSetup, DRIFTER } from '@/features/cars';
import { createRamp } from '@/features/input';
import type { Track } from '@/features/tracks';
import type { VehicleBody } from '@/features/vehicle-dynamics';
import { createDriftSession } from './drift';
import type { Company, DriftHand, DriftPilot } from './drift-pilot';
import { createDriftPilot } from './drift-pilot';
import type { Session } from './types';

export interface Nerve extends Omit<DriftHand, 'lock' | 'stray'> {
  /** Keys that are on or off, looked at anew every so many steps and answered one look later. 0 for sticks. */
  readonly beat: number;
}

/** Somebody on keys or sticks, who holds the lock through each bend and sets how wide the car goes with the gas. */
export const driverOn = (track: Track, nerve: Nerve): ((car: VehicleBody, s: number, other: Company | null) => void) => {
  const ramp = createRamp();
  const keys = { steer: 0, throttle: 0, brake: 0, directSteer: false, directPedals: false };
  let soon = { ...keys };
  let tick = 0;
  let pilot: DriftPilot | null = null;
  return (car, s, other) => {
    pilot ??= createDriftPilot(track, car, { ...nerve, lock: 1, stray: 0 });
    const want = nerve.beat === 0 || tick % nerve.beat === 0 ? pilot.think(s, other) : null;
    tick++;
    if (nerve.beat === 0 && want) {
      Object.assign(car.input, { steer: clamp(want.steer, -1, 1), throttle: want.throttle, brake: 0 });
      return;
    }
    if (want) {
      Object.assign(keys, soon);
      soon = { ...keys, steer: Math.abs(want.steer) < 0.4 ? 0 : Math.sign(want.steer), throttle: want.throttle > 0.45 ? 1 : 0 };
    }
    ramp.step(FIXED_DT, keys, 1);
    Object.assign(car.input, { steer: ramp.steer, throttle: ramp.throttle, brake: 0 });
  };
};

/** Drives a run alone. */
export const driftRun = (track: Track, nerve: Nerve, laps = 3, each?: (session: Session, car: VehicleBody) => void, bus = createEventBus()): Session => {
  const drive = driverOn(track, nerve);
  const session = createDriftSession(
    {
      mode: 'drift',
      trackId: track.def.id,
      time: 'night',
      limit: { kind: 'laps', laps },
      start: 'grid',
      difficulty: 'easy',
      seed: 1,
      assists: { steering: 0, stability: 0 },
      entries: [{ name: 'You', driver: 'player', carId: DRIFTER.id, power: 'electric', setup: defaultSetup(DRIFTER), look: { livery: '', custom: null, number: 7 }, skill: 0 }],
    },
    bus,
    (car) => drive(car, session.player?.s ?? 0, null),
    track,
  );
  const me = session.player;
  for (let i = 0; i < 240 * 200 && session.phase !== 'finished'; i++) {
    session.step(FIXED_DT);
    if (me) each?.(session, me.car);
  }
  return session;
};
