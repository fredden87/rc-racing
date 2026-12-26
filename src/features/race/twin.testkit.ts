import { createEventBus, FIXED_DT } from '@/shared';
import { defaultSetup, DRIFTER } from '@/features/cars';
import type { Track } from '@/features/tracks';
import { createDriftSession } from './drift';
import type { EntryConfig, Session } from './types';
import { CarContact } from './types';

export interface TwinRun {
  readonly session: Session;
  /** Knocks between the two cars, and the hardest of them, m/s. */
  readonly knocks: number;
  readonly worst: number;
}

/** A battle between two pilots of the club, the leader first. */
export const twinRun = (track: Track, skills: readonly [number, number], seed = 1, laps = 2): TwinRun => {
  const bus = createEventBus();
  let knocks = 0;
  let worst = 0;
  bus.on(CarContact, (e) => {
    if (e.kind !== 'car' || e.index !== 1 || e.speed < 0.5) return;
    knocks++;
    worst = Math.max(worst, e.speed);
  });
  const entry = (skill: number, i: number): EntryConfig => ({ name: `Driver ${i}`, driver: 'ai', carId: DRIFTER.id, power: 'electric', setup: defaultSetup(DRIFTER), look: { livery: '', custom: null, number: i + 1 }, skill });
  const session = createDriftSession(
    { mode: 'drift', trackId: track.def.id, time: 'night', limit: { kind: 'laps', laps }, start: 'grid', difficulty: 'easy', seed, assists: { steering: 0, stability: 0 }, entries: skills.map(entry) },
    bus,
    null,
    track,
  );
  for (let i = 0; i < 200 / FIXED_DT && session.phase !== 'finished'; i++) session.step(FIXED_DT);
  return { session, knocks, worst };
};
