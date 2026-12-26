import { clamp01, FIXED_DT, speedNumber, speedText } from '@/shared';
import type { CarSetup, CarSpec } from '@/features/cars';
import { CARS, defaultSetup, powertrainSpec, ruggedness, vehicleParams } from '@/features/cars';
import type { PowerType, PowertrainOutput } from '@/features/powertrain';
import { createPowertrain } from '@/features/powertrain';
import { surfaceAt, surfaceIndex } from '@/features/surfaces';

export interface CarStats {
  /** m/s on the flat. */
  readonly topSpeed: number;
  /** Seconds from rest to 30 km/h, Infinity if it never gets there. */
  readonly sprint: number;
  /** Cornering grip on packed clay, in g. */
  readonly grip: number;
  /** Ready to race, kg, with a full tank. */
  readonly weight: number;
  /** 0..1, how well it takes bumps and landings. */
  readonly rough: number;
}

const GRAVITY = 9.81;
const SPRINT_SPEED = 30 / 3.6;
const RUN_SECONDS = 8;

/**
 * Everything comes from the numbers the physics uses: the straight line figures from running the
 * real powertrain down a flat clay straight.
 */
export const carStats = (spec: CarSpec, power: PowerType, setup: CarSetup): CarStats => {
  const p = vehicleParams(spec, power, setup);
  const motor = createPowertrain(powertrainSpec(spec, power, setup));
  motor.startWarm();
  const clay = surfaceIndex('clay');
  const surface = surfaceAt(clay);
  const tyre = p.tires.table[clay] ?? 1;
  const awd = p.drive.front > 0;
  const radius = awd ? (p.wheelRadiusFront + p.wheelRadiusRear) / 2 : p.wheelRadiusRear;
  const mass = p.mass + motor.fuelMass();
  // Weight moves back under power and helps a rear driven car.
  const driven = awd ? 1 : Math.min(1, 1 - p.weightFront + 0.15);
  const traction = surface.grip * tyre * p.tires.rear * mass * GRAVITY * driven;
  const out: PowertrainOutput = { torque: 0, inertia: 0 };
  let speed = 0;
  let sprint = Infinity;
  for (let time = 0; time < RUN_SECONDS; time += FIXED_DT) {
    motor.step(FIXED_DT, 1, 0, speed / radius, out);
    const push = Math.min(out.torque / radius, traction);
    const resist = p.aero.drag * speed * speed + (speed > 0 ? surface.rolling * mass * GRAVITY : 0);
    const inertia = (out.inertia + 4 * p.wheelInertia) / (radius * radius);
    speed = Math.max(0, speed + ((push - resist) / (mass + inertia)) * FIXED_DT);
    if (sprint === Infinity && speed >= SPRINT_SPEED) sprint = time;
  }
  const corner = 7;
  const mu = (surface.grip * tyre * (p.tires.front + p.tires.rear)) / 2;
  return {
    topSpeed: speed,
    sprint,
    grip: (mu * (mass * GRAVITY + p.aero.downforce * corner * corner)) / (mass * GRAVITY),
    weight: p.mass + (power === 'nitro' ? spec.nitro.spec.tankMass : 0),
    rough: ruggedness(spec),
  };
};

/** The sprint is always the same: 0 to 30 km/h, or 19 mph. */
export const sprintName = (): string => `0-${speedNumber(SPRINT_SPEED)}`;

export interface StatRow {
  readonly id: keyof CarStats;
  readonly label: string;
  /** Bar length 0..1 against the best car of the fleet. */
  readonly bar: (s: CarStats) => number;
  readonly value: (s: CarStats) => string;
  /** The difference to another car in words, and whether it is an improvement. */
  readonly delta: (s: CarStats, other: CarStats) => { readonly text: string; readonly better: boolean } | null;
}

let fleet: CarStats[] | null = null;
const everyCar = (): CarStats[] =>
  (fleet ??= CARS.flatMap((spec) => (['electric', 'nitro'] as const).map((power) => carStats(spec, power, defaultSetup(spec)))));

const most = (pick: (s: CarStats) => number): number => Math.max(...everyCar().map(pick).filter(Number.isFinite));
const least = (pick: (s: CarStats) => number): number => Math.min(...everyCar().map(pick).filter(Number.isFinite));

const difference = (value: number, digits: number, unit: string, lowerIsBetter = false): { text: string; better: boolean } | null => {
  const shown = Number(value.toFixed(digits));
  if (!Number.isFinite(shown) || shown === 0) return null;
  return { text: `${shown > 0 ? '+' : ''}${shown.toFixed(digits)}${unit}`, better: lowerIsBetter ? shown < 0 : shown > 0 };
};

export const STAT_ROWS: readonly StatRow[] = [
  {
    id: 'topSpeed',
    label: 'Top speed',
    bar: (s) => clamp01(s.topSpeed / most((x) => x.topSpeed)),
    value: (s) => speedText(s.topSpeed),
    delta: (s, o) => difference(speedNumber(s.topSpeed) - speedNumber(o.topSpeed), 0, ''),
  },
  {
    id: 'sprint',
    label: 'Acceleration',
    bar: (s) => clamp01(least((x) => x.sprint) / s.sprint),
    value: (s) => (Number.isFinite(s.sprint) ? `${sprintName()} in ${s.sprint.toFixed(2)} s` : '-'),
    delta: (s, o) => difference(s.sprint - o.sprint, 2, ' s', true),
  },
  {
    id: 'grip',
    label: 'Grip on clay',
    bar: (s) => clamp01(s.grip / most((x) => x.grip)),
    value: (s) => `${s.grip.toFixed(2)} g`,
    delta: (s, o) => difference(s.grip - o.grip, 2, ''),
  },
  {
    id: 'weight',
    label: 'Weight',
    bar: (s) => clamp01(s.weight / most((x) => x.weight)),
    value: (s) => `${s.weight.toFixed(2)} kg`,
    delta: (s, o) => difference(s.weight - o.weight, 2, ' kg', true),
  },
  {
    id: 'rough',
    label: 'Rough ground',
    bar: (s) => s.rough,
    value: (s) => `${Math.round(s.rough * 100)}`,
    delta: (s, o) => difference(s.rough * 100 - o.rough * 100, 0, ''),
  },
];
