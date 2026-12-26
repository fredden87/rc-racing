export type PowerType = 'nitro' | 'electric';

/** Everything other slices may read about a running powertrain. Updated in place each step. */
export interface PowertrainState {
  readonly type: PowerType;
  /** Motor or engine speed. */
  rpm: number;
  readonly rpmMax: number;
  /** 0..1, how hard the motor works right now. */
  load: number;
  /** Throttle as the motor sees it, after lag and protection. */
  throttle: number;
  /** 1 or 2. Electric cars stay in 1. */
  gear: number;
  /** 0..1 clutch engagement. Electric is always 1. */
  clutch: number;
  /** Degrees Celsius. */
  temperature: number;
  readonly warnTemperature: number;
  readonly maxTemperature: number;
  /** Fuel or charge left, 0..1. */
  energy: number;
  /** Battery voltage under load, 0 for nitro. */
  voltage: number;
  /** False while a nitro engine is off or cranking. */
  running: boolean;
  /** 0..1 power cut by overheating. 0 = full power. */
  derate: number;
}

export interface PowertrainOutput {
  /** Total torque on the driven axles, Nm at the wheels. */
  torque: number;
  /** Rotating inertia of the motor as felt at the wheels, kg m2. */
  inertia: number;
}

export interface Powertrain {
  readonly state: PowertrainState;
  /** Kilograms of fuel on board now. A battery's mass never changes, so it returns 0. */
  fuelMass(): number;
  /**
   * Advances one fixed step. `wheelSpeed` is the mean speed of the driven wheels, rad/s. With `keepRevs` an engine off
   * the throttle is held just below the clutch's bite while the car rolls, as an experienced thumb does.
   */
  step(dt: number, throttle: number, brake: number, wheelSpeed: number, out: PowertrainOutput, keepRevs?: boolean): void;
  /** Adds energy during a pit stop. */
  addEnergy(fraction: number): void;
  /** Extra cooling during a pit stop or practice reset. */
  cool(degrees: number): void;
  /** Starts a nitro engine: 1.2 s of cranking, then idle. No effect when running. */
  start(): void;
  /** Runs it warm and idling at once, as on a grid after the warm-up. */
  startWarm(): void;
}

export interface ElectricSpec {
  readonly type: 'electric';
  readonly name: string;
  readonly cells: number;
  /** Motor speed constant, rpm per volt. */
  readonly kv: number;
  /** Winding plus controller plus pack resistance, ohm. */
  readonly resistance: number;
  readonly maxCurrent: number;
  /** Usable charge in ampere seconds, scaled so races need stops after a few minutes. */
  readonly capacity: number;
  readonly rotorInertia: number;
  /** Motor turns per wheel turn. */
  readonly gearRatio: number;
  /** 0..1 braking when the throttle is released. */
  readonly dragBrake: number;
  /** Heating and cooling factors. */
  readonly heat: number;
  readonly cooling: number;
}

export interface NitroSpec {
  readonly type: 'nitro';
  readonly name: string;
  readonly idleRpm: number;
  readonly peakRpm: number;
  readonly maxRpm: number;
  /** Crank torque at peakRpm, Nm. */
  readonly peakTorque: number;
  /** Seconds for the carburettor to follow the trigger. */
  readonly lag: number;
  readonly crankInertia: number;
  readonly clutchRpm: number;
  /** Engine turns per wheel turn in first and second gear. */
  readonly ratios: readonly [number, number];
  /** Engine rpm at which the two-speed shifts up. */
  readonly shiftRpm: number;
  readonly tankMass: number;
  /** Tank fraction burned per second at full power. */
  readonly burn: number;
  readonly heat: number;
  readonly cooling: number;
}

export type PowertrainSpec = ElectricSpec | NitroSpec;
