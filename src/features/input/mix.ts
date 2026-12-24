import { clamp01 } from '@/shared';
import type { DeviceTarget } from './ramp';

/** Raw positions of one device: steer -1..1, throttle and brake 0..1. */
export interface Positions {
  steer: number;
  throttle: number;
  brake: number;
}

/** A gamepad has a stick and triggers, and a d-pad and buttons that only know on and off. */
export interface Pad {
  readonly stick: Positions;
  readonly digital: Positions;
}

/** Fine near the middle, full lock at the end. Without it a thumb on glass steers twice as roughly as one on a stick. */
const thumbCurve = (raw: number, dead = 0): number => Math.sign(raw) * clamp01((Math.abs(raw) - dead) / (1 - dead)) ** 1.4;

/** Worn triggers do not come all the way back. Without this the car creeps off the grid by itself, which costs a jump start. */
const TRIGGER_REST = 0.1;
const squeeze = (raw: number): number => clamp01((raw - TRIGGER_REST) / (1 - TRIGGER_REST));

/**
 * Makes one target of all devices. What is only on or off goes through the ramps, what has travel is followed directly,
 * and on release the device that was used last decides: a gamepad lying on the desk does not change how keys feel.
 */
export const createMixer = () => {
  const target: DeviceTarget = { steer: 0, throttle: 0, brake: 0, directSteer: false, directPedals: false };
  return {
    target: target as Readonly<DeviceTarget>,
    read: (keys: Positions, pad: Pad | null, touch: Positions | null, deadzone: number): void => {
      const flick = keys.steer || pad?.digital.steer || 0;
      const glide = touch ? thumbCurve(touch.steer) : thumbCurve(pad?.stick.steer ?? 0, deadzone);
      target.steer = flick || glide;
      if (target.steer !== 0) target.directSteer = flick === 0;

      // Pedals on glass are on or off.
      const throttle = Math.max(keys.throttle, pad?.digital.throttle ?? 0, touch?.throttle ?? 0);
      const brake = Math.max(keys.brake, pad?.digital.brake ?? 0, touch?.brake ?? 0);
      const pressed = throttle > 0 || brake > 0;
      target.throttle = pressed ? throttle : squeeze(pad?.stick.throttle ?? 0);
      target.brake = pressed ? brake : squeeze(pad?.stick.brake ?? 0);
      if (target.throttle > 0 || target.brake > 0) target.directPedals = !pressed;
    },
  };
};
