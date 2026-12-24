import type { BarrierField, Ground } from '@/shared';
import type { PowerType, PowertrainSpec } from '@/features/powertrain';
import { createPowertrain } from '@/features/powertrain';
import { tireGripTable } from '@/features/surfaces';
import type { VehicleBody, VehicleParams } from '@/features/vehicle-dynamics';
import { createVehicle } from '@/features/vehicle-dynamics';
import type { CarSetup, CarSpec } from './types';

export const defaultSetup = (spec: CarSpec): CarSetup => ({
  tire: spec.defaultTire,
  gearing: 0,
  stiffness: 0,
  rideHeight: 0,
  dragBrake: 0,
});

/** The motor or engine with the chosen gearing and drag brake. */
export const powertrainSpec = (spec: CarSpec, power: PowerType, setup: CarSetup): PowertrainSpec => {
  const k = 1 - setup.gearing * 0.14;
  if (power === 'electric') {
    const motor = spec.electric.spec;
    return { ...motor, gearRatio: motor.gearRatio * k, dragBrake: motor.dragBrake * (1 + setup.dragBrake) };
  }
  const [first, second] = spec.nitro.spec.ratios;
  return { ...spec.nitro.spec, ratios: [first * k, second * k] };
};

/** Chassis numbers after the workshop: this is where power type and setup change the handling. */
export const vehicleParams = (spec: CarSpec, power: PowerType, setup: CarSetup): VehicleParams => {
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
    tires: { table: tireGripTable(setup.tire), front: gripFront, rear: gripRear },
  };
};

export const buildCar = (
  spec: CarSpec,
  power: PowerType,
  setup: CarSetup,
  ground: Ground,
  barriers: BarrierField,
): VehicleBody =>
  createVehicle(vehicleParams(spec, power, setup), createPowertrain(powertrainSpec(spec, power, setup)), ground, barriers);
