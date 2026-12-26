import type { CarSpec } from '../types';
import { electric, nitro } from './base';

/** Rear-driven on hard plastic tyres that hardly hold anything, with a gyro on the steering and front wheels that turn nearly sideways. */
export const sidestep: CarSpec = {
  id: 'sidestep',
  name: 'Sidestep',
  className: 'Drift car',
  personality: 'Plastic tyres, all the weight at the back and front wheels that turn until they look over their shoulder. It only goes straight if it has to.',
  price: 0,
  style: 'touring',
  defaultTire: 'slick',
  chassis: {
    rollerMass: 1.05,
    gyration: { x: 0.115, y: 0.12, z: 0.065 },
    cgHeight: 0.04,
    wheelbase: 0.257,
    trackFront: 0.176,
    trackRear: 0.17,
    weightFront: 0.44,
    wheelRadiusFront: 0.031,
    wheelRadiusRear: 0.031,
    wheelInertia: 4e-5,
    suspension: { travel: 0.028, stiffness: 300, bump: 9, rebound: 12, antiRollFront: 120, antiRollRear: 90, rollCenter: 0.6 },
    slipFloor: 0.6,
    steering: { maxAngle: 1.1, rate: 14, gyro: 0.8 },
    drive: { front: 0, lock: 1 },
    brakes: { torque: 0.5, front: 0.3 },
    aero: { drag: 0.006, downforce: 0.004 },
    hull: { halfWidth: 0.097, halfLength: 0.215, floor: -0.022, roof: 0.075 },
    airControl: 0.5,
    tank: { x: 0, y: 0, z: 0 },
    gripFront: 0.42,
    gripRear: 0.36,
  },
  electric: { spec: electric({ name: 'Sway 10.5', gearRatio: 9, kv: 2600, maxCurrent: 40, resistance: 0.04, capacity: 4000, dragBrake: 0.05 }), mass: 0.38 },
  // Drifting is done on batteries. The numbers are here because every car has them.
  nitro: { spec: nitro({ name: 'Sway .12', ratios: [11, 8], peakTorque: 0.12 }), mass: 0.5 },
  liveries: [{ id: 'lastlight', name: 'Last Light', base: '#3a2f6b', accent: '#ff7a3d', trim: '#f3ece0', pattern: 'sweep', price: 0 }],
};
