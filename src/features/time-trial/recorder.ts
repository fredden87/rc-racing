import { quat, vec3 } from '@/shared';
import type { Competitor, Session } from '@/features/race';
import type { Pose } from '@/features/vehicle-dynamics';
import { MAX_SAMPLES, SAMPLE_HZ, STRIDE, writeSample } from './codec';

export interface LapRecorder {
  /** Call after every physics step. */
  afterStep(): void;
}

/**
 * Follows the laps of a car in a session, the player's unless told otherwise. `onLap` gets each completed lap: its time and `count`
 * samples in `poses`, which is reused for the next lap.
 */
export const createLapRecorder = (session: Session, onLap: (time: number, poses: Float32Array, count: number) => void, me: Competitor | null = session.player): LapRecorder => {
  const poses = new Float32Array(MAX_SAMPLES * STRIDE);
  const pose: Pose = { position: vec3(), rotation: quat() };
  let lap = -1;
  let count = 0;
  let tooLong = false;

  const sample = (): void => {
    if (!me) return;
    if (count >= MAX_SAMPLES) {
      tooLong = true;
      return;
    }
    me.car.readPose(1, pose);
    writeSample(poses, count++, pose);
  };

  return {
    afterStep: () => {
      if (!me || me.lapTime === null) return;
      if (me.lap !== lap) {
        if (lap >= 0 && me.lap === lap + 1 && me.lastLap !== null && !tooLong) {
          sample();
          onLap(me.lastLap, poses, count);
        }
        lap = me.lap;
        count = 0;
        tooLong = false;
      }
      // Half a step of slack, so rounding never drops the sample that falls on a step.
      while (!tooLong && me.lapTime + 0.002 >= count / SAMPLE_HZ) sample();
    },
  };
};
