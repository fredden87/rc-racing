import type { PowerType } from '@/features/powertrain';
import { vehicleParams } from '../build';
import type { BodyStyle, CarSetup, CarSpec } from '../types';

export interface Axle {
  readonly front: boolean;
  /** Position along the car, relative to the centre of gravity. */
  readonly z: number;
  readonly half: number;
  readonly radius: number;
  readonly width: number;
  /** Spring compression of the standing car. */
  readonly sag: number;
  /** Height of the wheel centre of the standing car, relative to the centre of gravity. */
  readonly rest: number;
}

/** Every measure the model is built from, taken from the same numbers the physics runs on. */
export interface Dims {
  readonly style: BodyStyle;
  readonly power: PowerType;
  readonly front: Axle;
  readonly rear: Axle;
  readonly travel: number;
  readonly maxSteer: number;
  readonly frontDriven: boolean;
  /** Top of the chassis plate. */
  readonly deck: number;
  readonly floor: number;
  readonly halfLength: number;
  readonly halfWidth: number;
  readonly cgHeight: number;
}

/** Tyre width as a share of the wheel radius, front and rear. */
const WIDTHS: Record<BodyStyle, readonly [number, number]> = {
  buggy2: [0.66, 0.98],
  buggy4: [0.84, 0.95],
  truggy: [0.95, 0.95],
  monster: [1.1, 1.1],
  shortcourse: [0.85, 0.85],
  touring: [0.8, 0.8],
  formula: [0.84, 1.18],
  crawler: [0.92, 0.92],
  drift: [0.86, 0.92],
  rally: [0.78, 0.78],
};

export const carDims = (spec: CarSpec, power: PowerType, setup: CarSetup): Dims => {
  const p = vehicleParams(spec, power, setup);
  const axle = (front: boolean): Axle => {
    const share = front ? p.weightFront : 1 - p.weightFront;
    const radius = front ? p.wheelRadiusFront : p.wheelRadiusRear;
    return {
      front,
      z: front ? p.wheelbase * (1 - p.weightFront) : -p.wheelbase * p.weightFront,
      half: (front ? p.trackFront : p.trackRear) / 2,
      radius,
      width: radius * WIDTHS[spec.style][front ? 0 : 1],
      sag: (p.mass * 9.81 * share * 0.5) / p.suspension.stiffness,
      rest: radius - p.cgHeight,
    };
  };
  return {
    style: spec.style,
    power,
    front: axle(true),
    rear: axle(false),
    travel: p.suspension.travel,
    maxSteer: p.steering.maxAngle,
    frontDriven: p.drive.front > 0,
    deck: p.hull.floor + 0.006,
    floor: p.hull.floor,
    halfLength: p.hull.halfLength,
    halfWidth: p.hull.halfWidth,
    cgHeight: p.cgHeight,
  };
};
