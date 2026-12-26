import type { Vec3 } from '@/shared';
import { addScaled, clamp, clamp01, dot } from '@/shared';
import type { Assists } from './types';

/** How fast a freestyle car turns over with the trigger held, rad/s. */
const FLIP_RATE = 9;
/** How firmly the stability help lines a flying car up with its course, 1/s2, and how it settles there, 1/s. */
const NOSE_HOME = 140;
const NOSE_CALM = 20;
/** A car on its front wheels alone: from this far nose down (sine) the stability help catches it, 1/s2, and stops the turn, 1/s. */
export const TIPPING = 0.15;
const CATCH_NOSE = 200;
const CATCH_CALM = 60;
/** In the air: this far below its flight path (sine) a nose is no longer the driver's doing. */
const DIVING = 0.2;
/** Bouncing along on two wheels or fewer: from this much tilt (sine) it levels the car like one in the air. No berm is this steep. */
const TILTED = 0.3;
const LEVEL_ROLL = 170;
const LEVEL_CALM = 20;

/** The moving parts of the car this works with. All are the vehicle's own, read and written in place. */
interface Attitude {
  readonly velocity: Readonly<Vec3>;
  readonly angularVelocity: Readonly<Vec3>;
  /** World axes, added to. */
  readonly torque: Vec3;
  readonly up: Readonly<Vec3>;
  readonly fwd: Readonly<Vec3>;
  readonly left: Readonly<Vec3>;
  /** Principal moments: pitch, yaw, roll. */
  readonly inertia: Readonly<Vec3>;
  readonly airControl: number;
  readonly assists: Assists;
}

export interface Balance {
  /** All wheels off the ground. */
  fly(throttle: number, brake: number): void;
  /** The same in freestyle, where the car may turn right over. */
  trick(throttle: number, brake: number, airTime: number): void;
  /** Some wheels down. `tailUp`: neither of the rear ones. */
  steady(touching: number, tailUp: boolean): void;
}

/** Keeps the car on its wheels: what the trigger does to it in the air, and how the stability help levels and catches it. */
export const createBalance = ({ velocity, angularVelocity, torque, up, fwd, left, inertia, airControl, assists }: Attitude): Balance => {
  /** Wheels spinning up or stopping twist the light chassis the other way: throttle lifts the nose. */
  const fly = (throttle: number, brake: number): void => {
    const pitchRate = dot(angularVelocity, left);
    // Positive pitch about +x (left) is nose down.
    let want = (brake - Math.max(0, throttle)) * 5.5;
    const a = assists.stability;
    const path = velocity.y / Math.max(2, Math.hypot(velocity.x, velocity.z));
    const nose = fwd.y - clamp(path, -0.35, 0.35);
    // Help from half way up: the trigger still tips the car, but a finger that stays on it does not flip it over.
    if (a > 0) want *= 1 - Math.min(1, a * 2) * clamp01((Math.abs(nose) - 0.12) / 0.33) * (nose * want < 0 ? 1 : 0);
    const command = Math.abs(want) > 0.2;
    addScaled(torque, left, clamp((want - pitchRate) * (command ? 7 : 0.8), -38, 38) * inertia.x * airControl);
    if (a > 0) {
      // Level the roll, and with no trigger input follow the flight path.
      const rollRate = dot(angularVelocity, fwd);
      addScaled(torque, fwd, (-left.y * LEVEL_ROLL - rollRate * LEVEL_CALM) * inertia.z * a);
      if (!command) addScaled(torque, left, (nose * 30 - pitchRate * 6) * inertia.x * a);
      // Tripped by the face of a roller: caught here too, or it goes over its nose between that roller and the next.
      if (nose < -DIVING) addScaled(torque, left, ((nose + DIVING) * CATCH_NOSE - Math.max(0, pitchRate) * CATCH_CALM) * inertia.x * a);
      // Taken with lock on, a jump leaves the car turning: bring the nose back over its course, or it lands crooked and darts off.
      const along = dot(velocity, fwd);
      const astray = along > 2 ? clamp(Math.atan2(dot(velocity, left), along), -0.8, 0.8) : 0;
      addScaled(torque, up, (astray * NOSE_HOME - dot(angularVelocity, up) * NOSE_CALM) * inertia.y * Math.min(1, a * 2));
    }
  };

  /** The same twist, by a car made for it: a full turn takes three quarters of a second. */
  const trick = (throttle: number, brake: number, airTime: number): void => {
    const pitchRate = dot(angularVelocity, left);
    const command = brake - Math.max(0, throttle);
    // A hop over a bump on the throttle is no trick yet.
    if (Math.abs(command) > 0.2 && airTime > 0.08) addScaled(torque, left, clamp((command * FLIP_RATE - pitchRate) * 8, -70, 70) * inertia.x * airControl);
    else {
      // The short way round to wheels down, nose along the flight path.
      const path = Math.atan2(velocity.y, Math.max(2, Math.hypot(velocity.x, velocity.z)));
      const nose = Math.atan2(fwd.y, up.y) - clamp(path, -0.5, 0.35);
      addScaled(torque, left, (Math.atan2(Math.sin(nose), Math.cos(nose)) * 55 - pitchRate * 12) * inertia.x);
    }
    addScaled(torque, fwd, (-left.y * LEVEL_ROLL - dot(angularVelocity, fwd) * LEVEL_CALM) * inertia.z);
    addScaled(torque, up, -dot(angularVelocity, up) * 2.5 * inertia.y);
  };

  const steady = (touching: number, tailUp: boolean): void => {
    if (assists.stability > 0 && fwd.y < -TIPPING && up.y > 0 && tailUp) {
      // A roller has kicked the tail up. Left alone, and with the brake on, the car goes over its nose.
      const over = dot(angularVelocity, left);
      addScaled(torque, left, -((-TIPPING - fwd.y) * CATCH_NOSE + Math.max(0, over) * CATCH_CALM) * inertia.x * assists.stability);
    }
    const tilt = Math.abs(left.y) - TILTED;
    if (assists.stability > 0 && touching <= 2 && tilt > 0 && up.y > 0)
      addScaled(torque, fwd, (-Math.sign(left.y) * tilt * LEVEL_ROLL * 2 - dot(angularVelocity, fwd) * LEVEL_CALM) * inertia.z * assists.stability);
  };

  return { fly, trick, steady };
};
