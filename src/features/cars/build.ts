import type { BarrierField, Ground } from '@/shared';
import type { PowerType, PowertrainSpec } from '@/features/powertrain';
import { createPowertrain } from '@/features/powertrain';
import { clamp01 } from '@/shared';
import { SURFACES, tireGripTable } from '@/features/surfaces';
import type { VehicleBody, VehicleParams } from '@/features/vehicle-dynamics';
import { createVehicle } from '@/features/vehicle-dynamics';
import type { CarSetup, CarSpec } from './types';

export const defaultSetup = (spec: CarSpec): CarSetup => ({
  tire: spec.defaultTire,
  gearing: 0,
  stiffness: 0,
  rideHeight: 0,
  dragBrake: 0,
  timing: 0,
  needle: 0,
});

/** The motor or engine with the chosen gearing, drag brake and tune. */
export const powertrainSpec = (spec: CarSpec, power: PowerType, setup: CarSetup): PowertrainSpec => {
  const k = 1 - setup.gearing * 0.14;
  if (power === 'electric') {
    const motor = spec.electric.spec;
    // Timing trades torque per ampere for revs, and the losses all end up as heat.
    return { ...motor, kv: motor.kv * (1 + setup.timing * 0.06), heat: motor.heat * (1 + setup.timing * 0.25), gearRatio: motor.gearRatio * k, dragBrake: motor.dragBrake * (1 + setup.dragBrake) };
  }
  const engine = spec.nitro.spec;
  const [first, second] = engine.ratios;
  const lean = setup.needle;
  // Less fuel in the mixture burns hotter and answers sharper; too much of it cools the engine and drowns it.
  return {
    ...engine,
    ratios: [first * k, second * k],
    peakTorque: engine.peakTorque * (1 + lean * 0.16),
    lag: engine.lag * (1 - lean * 0.18),
    burn: engine.burn * (1 - lean * 0.1),
    heat: engine.heat * (1 + lean * 0.32),
  };
};

/** Grip the right springs, or the right ride height, are worth over the kit where it matters most. */
const SETUP_GRIP = 0.03;
/** Bumps in metres on which the kit setup is the best there is: about those of packed clay. */
const KIT_BUMPS = 0.003;

/**
 * How well the chassis lets the tyres work on each surface, 1 for the kit. Smooth ground wants stiff
 * and low, rough ground soft and high, and too much of either loses more than the right amount gains.
 */
export const setupGrip = (setup: Pick<CarSetup, 'stiffness' | 'rideHeight'>): Float32Array => {
  const gain = (value: number, ideal: number): number => SETUP_GRIP * (2 * ideal * value - value * value);
  return Float32Array.from(SURFACES, ({ bumps }) => {
    const smooth = Math.max(-1, 1 - bumps / KIT_BUMPS) * 0.9;
    return 1 + gain(setup.stiffness, smooth) + gain(setup.rideHeight, -smooth);
  });
};

/** 0..1 in hundredths, how well a car takes bumps and landings: long travel, tall wheels and clearance. */
export const ruggedness = ({ chassis: c }: CarSpec): number =>
  Math.round(clamp01((0.55 * c.suspension.travel) / 0.092 + (0.3 * c.wheelRadiusRear) / 0.072 + (0.15 * (c.cgHeight + c.hull.floor)) / 0.055) * 100) / 100;

/** The ruggedness of the first car, for which the surface grips are written, and the grip a full point of it is worth in ruts. */
const REFERENCE = 0.56;
const RUGGED_GRIP = 0.22;

/** Low cars on slicks: they need smooth ground. */
export const isRoadCar = ({ style }: Pick<CarSpec, 'style'>): boolean => style === 'touring' || style === 'formula';

/** Grip a road car loses at least on anything coarser than asphalt: its floor skims the ground and small wheels drop into every hollow. */
const ROAD_CAR_LOSS = 0.06;
const COARSE = 0.0011;

/** Grip a car keeps on each surface because its wheels follow the ruts. Up to clay it is 1 for all but road cars. */
export const ruggedGrip = (spec: CarSpec): Float32Array =>
  Float32Array.from(SURFACES, ({ bumps }) => {
    const ruts = 1 + RUGGED_GRIP * (ruggedness(spec) - REFERENCE) * clamp01((bumps - KIT_BUMPS) / 0.004);
    return isRoadCar(spec) && bumps > COARSE ? Math.min(ruts, 1 - ROAD_CAR_LOSS) : ruts;
  });

/** Grip of a car on each surface with this much water about, 0..1. Written into `out` if there is one, for another `tire` than the setup's if that is on. */
export const gripTable = (spec: CarSpec, setup: CarSetup, wetness = 0, out?: Float32Array, tire = setup.tire): Float32Array => {
  const table = tireGripTable(tire, wetness, out);
  const chassis = setupGrip(setup);
  const rugged = ruggedGrip(spec);
  for (let i = 0; i < table.length; i++) table[i] = (table[i] ?? 1) * (chassis[i] ?? 1) * (rugged[i] ?? 1);
  return table;
};

/** Chassis numbers after the workshop: this is where power type and setup change the handling. */
export const vehicleParams = (spec: CarSpec, power: PowerType, setup: CarSetup, wetness = 0): VehicleParams => {
  const { rollerMass, gripFront, gripRear, ...c } = spec.chassis;
  const stiff = 1 + setup.stiffness * 0.35;
  const lift = setup.rideHeight * c.suspension.travel * 0.16;
  const isNitro = power === 'nitro';
  return {
    ...c,
    mass: rollerMass + (isNitro ? spec.nitro.mass : spec.electric.mass),
    // The engine sits higher and further back than a flat pack.
    cgHeight: c.cgHeight + lift + (isNitro ? 0.003 : 0),
    weightFront: c.weightFront - (isNitro ? 0.012 : 0),
    suspension: {
      ...c.suspension,
      stiffness: c.suspension.stiffness * stiff * (isNitro ? 1.1 : 1),
      bump: c.suspension.bump * Math.sqrt(stiff),
      rebound: c.suspension.rebound * Math.sqrt(stiff),
      antiRollFront: c.suspension.antiRollFront * stiff,
      antiRollRear: c.suspension.antiRollRear * stiff,
    },
    // Fuel cars stop on a steel disc, electric cars on the motor.
    brakes: isNitro ? { ...c.brakes, torque: c.brakes.torque * 1.15 } : c.brakes,
    hull: { ...c.hull, floor: c.hull.floor - lift * 0.6 },
    tires: { table: gripTable(spec, setup, wetness), front: gripFront, rear: gripRear },
  };
};

export const buildCar = (
  spec: CarSpec,
  power: PowerType,
  setup: CarSetup,
  ground: Ground,
  barriers: BarrierField,
  wetness = 0,
): VehicleBody =>
  createVehicle(vehicleParams(spec, power, setup, wetness), createPowertrain(powertrainSpec(spec, power, setup)), ground, barriers);
