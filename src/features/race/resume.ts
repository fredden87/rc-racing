import type { Session } from './types';

/** Numbers counted after a pause, and how long each stands. */
const COUNT = 3;
const BEAT = 0.55;

/** Whether anybody comes back to a car on the move. At rest, or with the car in other hands, the race just goes on. */
export const needsCount = (session: Session): boolean =>
  session.phase === 'racing' && [session.player, session.guest].some((me) => me !== null && !me.finished && !me.car.held && me.resetting === 0 && (me.car.speed > 1 || me.car.airTime > 0));

export interface ResumeCount {
  readonly running: boolean;
  start(): void;
  cancel(): void;
  /** Counts down in real time. Returns true once, when the race goes on. */
  step(dt: number): boolean;
}

/** The moment a driver gets to find the controls again. `tick` hears each number as it comes up. */
export const createResumeCount = (tick: (seconds: number) => void): ResumeCount => {
  let left = 0;
  return {
    get running() {
      return left > 0;
    },
    start: () => {
      left = COUNT * BEAT;
      tick(COUNT);
    },
    cancel: () => {
      left = 0;
    },
    step: (dt) => {
      if (left <= 0) return false;
      const before = Math.ceil(left / BEAT - 1e-9);
      left = Math.max(0, left - dt);
      const now = Math.ceil(left / BEAT - 1e-9);
      if (now !== before && now > 0) tick(now);
      return left === 0;
    },
  };
};
