import { createEventBus, FIXED_DT } from '@/shared';
import type { Difficulty } from '@/features/ai-drivers';
import { carById, defaultSetup } from '@/features/cars';
import type { PowerType } from '@/features/powertrain';
import { bestTire, createSession } from '@/features/race';
import type { Track } from '@/features/tracks';
import type { Mark } from './board';
import { STRIDE } from './codec';
import type { Ghost } from './ghost';
import { createGhost } from './ghost';
import { createLapRecorder } from './recorder';

/** The first lap starts from rest and still searches for the limit. */
const LAPS = 3;
/** A driver who has not managed that by now never will. */
const GIVE_UP = 150;

const PACE: Readonly<Record<Mark['id'], Difficulty>> = { newcomer: 'easy', regular: 'medium', record: 'hard' };

export interface Pacer {
  readonly done: boolean;
  /** The driver's best lap once done. Null if none was completed. */
  readonly ghost: Ghost | null;
  /** The best lap as it was driven, before it is fitted to the time of the mark. */
  readonly best: number | null;
  /** Drives on for this many physics steps. */
  work(steps: number): void;
}
/** Physics steps at a time for a caller who waits for the lap. */
export const AT_ONCE = 4800;

/** The same lap driven a little slower or quicker, so that it takes exactly `time`. */
const retimed = (ghost: Ghost, time: number): Ghost => {
  const k = ghost.time / time;
  return { time, pose: (t, out) => ghost.pose(t * k, out), timeAt: (metres) => ghost.timeAt(metres) / k };
};

/**
 * Drives the lap behind a mark of the lap board, out of sight and as quickly as the computer can: the same driver, car
 * and physics as in a race, so nothing has to be stored and the ghost shows a line that really works.
 */
export const createPacer = (track: Track, power: PowerType, mark: Omit<Mark, 'prize'>): Pacer => {
  const spec = carById(mark.carId);
  const session = createSession(
    {
      mode: 'practice',
      trackId: track.def.id,
      time: track.def.times[0] ?? 'noon',
      limit: { kind: 'open' },
      start: 'grid',
      difficulty: PACE[mark.id],
      seed: 5,
      assists: { steering: 0.5, stability: 0.5 },
      entries: [
        {
          name: mark.name, driver: 'ai', carId: spec.id, power, skill: 0.6,
          setup: { ...defaultSetup(spec), tire: bestTire(track.def) },
          look: { livery: spec.liveries[0]?.id ?? '', custom: null, number: mark.number },
        },
      ],
    },
    createEventBus(),
    null,
    track,
  );
  const driver = session.competitors[0] ?? null;
  let best: { time: number; poses: Float32Array; count: number } | null = null;
  let done = false;
  let ghost: Ghost | null = null;
  const recorder = createLapRecorder(
    session,
    (time, poses, count) => {
      if (!best || time < best.time) best = { time, poses: poses.slice(0, count * STRIDE), count };
    },
    driver,
  );
  return {
    get done() {
      return done;
    },
    get best() {
      return best?.time ?? null;
    },
    get ghost() {
      return ghost;
    },
    work: (steps) => {
      for (let i = 0; i < steps && !done; i++) {
        session.step(FIXED_DT);
        recorder.afterStep();
        done = (driver?.lap ?? LAPS) >= LAPS || session.time > GIVE_UP;
      }
      if (done && best && !ghost) ghost = retimed(createGhost(best.poses, best.count, best.time, track), mark.time);
    },
  };
};
