/** The steps of the driving lesson and what the car has to do to complete each. No DOM here. */
import type { PowerType } from '@/features/powertrain';

export type StepId = 'steer' | 'brake' | 'air' | 'reset' | 'electric-launch' | 'electric-drag' | 'nitro-launch' | 'nitro-shift' | 'summary';

export interface Step {
  readonly id: StepId;
  /** The car this step is driven in. */
  readonly power: PowerType;
  /** Each section is a fresh session starting on the grid, so both launches are from the same spot. */
  readonly section: 'basics' | 'electric' | 'nitro';
}

export const STEPS: readonly Step[] = [
  { id: 'steer', power: 'electric', section: 'basics' },
  { id: 'brake', power: 'electric', section: 'basics' },
  { id: 'air', power: 'electric', section: 'basics' },
  { id: 'reset', power: 'electric', section: 'basics' },
  { id: 'electric-launch', power: 'electric', section: 'electric' },
  { id: 'electric-drag', power: 'electric', section: 'electric' },
  { id: 'nitro-launch', power: 'nitro', section: 'nitro' },
  { id: 'nitro-shift', power: 'nitro', section: 'nitro' },
  { id: 'summary', power: 'nitro', section: 'nitro' },
];

/** Speed a launch is timed to, m/s. */
export const LAUNCH_SPEED = 7;

/** What the car is doing, read once per frame. */
export interface Facts {
  readonly dt: number;
  readonly speed: number;
  /** rad/s, positive turning left. */
  readonly yawRate: number;
  readonly throttle: number;
  readonly brake: number;
  readonly airTime: number;
  readonly upright: number;
  readonly gear: number;
  /** A marshal is on the way. */
  readonly resetting: boolean;
  /** Metres to the lip of the big jump, negative just after it. */
  readonly toJump: number;
}

export interface Lesson {
  readonly step: Step;
  /** Position of the step in STEPS. */
  readonly index: number;
  /** The goal is reached; the next step follows after a moment. */
  readonly done: boolean;
  /** Feedback on the last attempt, '' when there is nothing to say. */
  readonly note: string;
  /** Seconds from the trigger pull to LAUNCH_SPEED, once measured. */
  readonly launch: Readonly<Record<PowerType, number | null>>;
  update(facts: Facts): void;
  skip(): void;
}

/** Seconds a completed step stays up, longer where there is a result to read. */
const PAUSE = 1.6;
const READ = 3.8;

export const createLesson = (): Lesson => {
  let index = 0;
  let done = false;
  let note = '';
  let wait = 0;
  const launch: Record<PowerType, number | null> = { electric: null, nitro: null };
  // Scratch for the current step.
  let left = false;
  let right = false;
  let fast = false;
  let braked = false;
  let flying = 0;
  let pitched = false;
  let jumps = 0;
  let calledMarshal = false;
  let armed = false;
  let clock = -1;
  let from = 0;

  const clear = (): void => {
    done = false;
    note = '';
    left = right = fast = braked = pitched = calledMarshal = armed = false;
    flying = jumps = from = 0;
    clock = -1;
  };
  const advance = (): void => {
    if (index < STEPS.length - 1) index++;
    clear();
  };
  const complete = (message: string, seconds = PAUSE): void => {
    done = true;
    note = message;
    wait = seconds;
  };

  const timeLaunch = (f: Facts, power: PowerType): void => {
    if (f.speed < 0.4 && f.throttle < 0.15) {
      armed = true;
      clock = -1;
    }
    if (armed && clock < 0 && f.throttle > 0.6) clock = 0;
    if (clock < 0) return;
    clock += f.dt;
    if (f.speed >= LAUNCH_SPEED) {
      launch[power] = clock;
      const other = launch.electric;
      complete(
        power === 'electric' || other === null
          ? `${clock.toFixed(2)} s to speed.`
          : `${clock.toFixed(2)} s to speed. Electric took ${other.toFixed(2)} s.`,
        READ,
      );
    } else if (f.throttle < 0.4) {
      clock = -1;
      // A dab that did not move the car, or a key still held from the step before, is no launch.
      if (f.speed < 1) return;
      armed = false;
      note = 'Stop again, then one full pull and hold it.';
    }
  };

  const update = (f: Facts): void => {
    const step = STEPS[index] as Step;
    if (step.id === 'summary') return;
    if (done) {
      wait -= f.dt;
      if (wait <= 0) advance();
      return;
    }
    switch (step.id) {
      case 'steer':
        if (f.speed > 1.5 && f.yawRate > 0.8) left = true;
        if (f.speed > 1.5 && f.yawRate < -0.8) right = true;
        note = left && !right ? 'Left done. Now right.' : right && !left ? 'Right done. Now left.' : '';
        if (left && right) complete('Small thumb movements are enough.');
        break;
      case 'brake':
        if (f.speed > 6) {
          fast = true;
          note = 'Now brake to a stop.';
        }
        if (fast && f.brake > 0.5) braked = true;
        if (braked && f.speed < 1.2) complete('Brake in a straight line, then turn.');
        break;
      case 'air':
        if (f.airTime > 0.15 && f.toJump < 0.5 && f.toJump > -6) {
          flying = f.airTime;
          if (f.throttle > 0.3 || f.brake > 0.3) pitched = true;
        } else if (flying > 0 && f.airTime === 0) {
          jumps++;
          flying = 0;
          if (pitched && f.upright > 0.7) complete('Land on all four and the speed stays with you.');
          else if (jumps >= 3) complete('Practise it: the trigger is your pitch control.');
          else note = pitched ? 'Level it out before you land. Once more next lap.' : 'Next time, work the trigger while you are in the air.';
          pitched = false;
        }
        break;
      case 'reset':
        if (f.resetting) {
          calledMarshal = true;
          note = 'Marshal on the way.';
        } else if (calledMarshal) complete('Back where you left the track. It costs time, not the race.');
        break;
      case 'electric-launch':
        timeLaunch(f, 'electric');
        break;
      case 'electric-drag':
        if (f.speed > 5 && f.throttle < 0.05 && f.brake < 0.05) {
          if (from === 0) from = f.speed;
          if (from - f.speed > 1.8) complete('That is the drag brake: lift and the motor slows the car.', READ);
        } else from = 0;
        break;
      case 'nitro-launch':
        timeLaunch(f, 'nitro');
        break;
      case 'nitro-shift':
        if (f.gear === 2 && f.speed > 6) complete('Second gear. The engine drops back and pulls again.', READ);
        break;
    }
  };

  return {
    get step() {
      return STEPS[index] as Step;
    },
    get index() {
      return index;
    },
    get done() {
      return done;
    },
    get note() {
      return note;
    },
    launch,
    update,
    skip: advance,
  };
};
