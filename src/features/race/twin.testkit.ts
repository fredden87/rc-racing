import { createEventBus, FIXED_DT, wrap } from '@/shared';
import { defaultSetup, DRIFTER } from '@/features/cars';
import type { Track } from '@/features/tracks';
import { createDriftSession } from './drift';
import type { Nerve } from './drifting.testkit';
import { driverOn } from './drifting.testkit';
import type { EntryConfig, Session } from './types';
import { CarContact } from './types';

/** Metres to the other car, below 0 when it is behind. */
const ahead = (track: Track, from: number, to: number): number => {
  const { length } = track.center;
  return wrap(to - from + length / 2, length) - length / 2;
};

export interface TwinRun {
  readonly session: Session;
  /** Knocks between the two cars, and the hardest of them, m/s. */
  readonly knocks: number;
  readonly worst: number;
}

/** A battle, the leader first: a pilot of the club with this skill, or somebody on keys. */
export const twinRun = (track: Track, sides: readonly [number | Nerve, number | Nerve], seed = 1, laps = 2): TwinRun => {
  const bus = createEventBus();
  let knocks = 0;
  let worst = 0;
  bus.on(CarContact, (e) => {
    if (e.kind !== 'car' || e.index !== 1 || e.speed < 0.5) return;
    knocks++;
    worst = Math.max(worst, e.speed);
  });
  const entry = (side: number | Nerve, i: number): EntryConfig => ({ name: `Driver ${i}`, driver: typeof side === 'number' ? 'ai' : 'player', carId: DRIFTER.id, power: 'electric', setup: defaultSetup(DRIFTER), look: { livery: '', custom: null, number: i + 1 }, skill: typeof side === 'number' ? side : 0 });
  const nerve = sides.find((side) => typeof side !== 'number');
  const drive = nerve ? driverOn(track, nerve) : null;
  const session: Session = createDriftSession(
    { mode: 'drift', trackId: track.def.id, time: 'night', limit: { kind: 'laps', laps }, start: 'grid', difficulty: 'easy', seed, assists: { steering: 0, stability: 0 }, entries: sides.map(entry) },
    bus,
    (car) => {
      const [me, other] = [session.player, session.competitors.find((c) => c !== session.player)];
      if (me && other) drive?.(car, me.s, session.phase !== 'racing' || other.finished ? null : { car: other.car, ahead: ahead(track, me.s, other.s) });
    },
    track,
  );
  for (let i = 0; i < 200 / FIXED_DT && session.phase !== 'finished'; i++) session.step(FIXED_DT);
  return { session, knocks, worst };
};
