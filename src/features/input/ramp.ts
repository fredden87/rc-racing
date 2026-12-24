import { clamp, clamp01, lerp } from '@/shared';

export interface DeviceTarget {
  steer: number;
  throttle: number;
  brake: number;
  /** True for sticks, triggers and a thumb on glass, which are followed directly. */
  directSteer: boolean;
  directPedals: boolean;
}

/**
 * What the car gets from the devices. Keys and buttons ramp like a thumb on a wheel: quick to add lock, quicker to
 * let go. Runs once per physics step, so the same key press drives the same at any frame rate.
 */
export const createRamp = () => {
  const out = {
    steer: 0,
    throttle: 0,
    brake: 0,
    step: (dt: number, target: DeviceTarget, steerSpeed: number): void => {
      if (target.directSteer) out.steer = clamp(target.steer, -1, 1);
      else {
        const rate = (target.steer === 0 ? 11 : Math.sign(target.steer) !== Math.sign(out.steer) && out.steer !== 0 ? 13 : 6.5) * steerSpeed;
        out.steer += clamp(target.steer - out.steer, -rate * dt, rate * dt);
      }
      if (target.directPedals) {
        out.throttle = clamp01(target.throttle);
        out.brake = clamp01(target.brake);
        return;
      }
      out.throttle = lerp(out.throttle, target.throttle, 1 - Math.exp(-(target.throttle > out.throttle ? 16 : 30) * dt));
      out.brake = lerp(out.brake, target.brake, 1 - Math.exp(-22 * dt));
    },
  };
  return out;
};
