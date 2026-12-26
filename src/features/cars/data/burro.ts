import type { CarSpec } from '../types';
import { electric, nitro } from './base';

/** Geared so low that the trigger sets the speed and not the power, with both axles locked and next to no springs. */
export const burro: CarSpec = {
  id: 'burro',
  name: 'Burro',
  className: 'Rock crawler',
  personality: 'Walks where the others fly. Portal axles, locked differentials, tyres like dough and all the time in the world.',
  price: 0,
  style: 'crawler',
  defaultTire: 'block',
  chassis: {
    rollerMass: 1.95,
    gyration: { x: 0.12, y: 0.135, z: 0.085 },
    cgHeight: 0.078,
    wheelbase: 0.315,
    trackFront: 0.265,
    trackRear: 0.265,
    weightFront: 0.57,
    wheelRadiusFront: 0.066,
    wheelRadiusRear: 0.066,
    wheelInertia: 5e-4,
    suspension: { travel: 0.085, stiffness: 165, bump: 9, rebound: 11, antiRollFront: 0, antiRollRear: 12, rollCenter: 0.4 },
    slipFloor: 0.4,
    steering: { maxAngle: 0.72, rate: 5 },
    drive: { front: 0.5, lock: 1 },
    brakes: { torque: 3, front: 0.5 },
    aero: { drag: 0.012, downforce: 0 },
    hull: { halfWidth: 0.085, halfLength: 0.19, floor: -0.012, roof: 0.115 },
    airControl: 0.2,
    tank: { x: 0, y: 0, z: 0 },
    gripFront: 1.12,
    gripRear: 1.12,
  },
  electric: { spec: electric({ name: 'Plod 35T', gearRatio: 42, kv: 850, maxCurrent: 14, resistance: 0.11, capacity: 3000, rotorInertia: 2.5e-6, dragBrake: 1, heat: 0.03 }), mass: 0.42 },
  // Nobody crawls on nitro: an engine wants revs. The numbers are here because every car has them.
  nitro: { spec: nitro({ name: 'Plod .12', ratios: [90, 80], peakTorque: 0.09 }), mass: 0.5 },
  liveries: [{ id: 'canteen', name: 'Canteen', base: '#c9b48a', accent: '#8a3b22', trim: '#1d1f1c', pattern: 'split', price: 0 }],
};
