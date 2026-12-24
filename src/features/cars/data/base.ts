import type { ElectricSpec, NitroSpec } from '@/features/powertrain';

export const electric = (v: Partial<ElectricSpec> & Pick<ElectricSpec, 'name' | 'gearRatio'>): ElectricSpec => ({
  type: 'electric',
  cells: 2,
  kv: 3150,
  resistance: 0.032,
  maxCurrent: 56,
  capacity: 3700,
  rotorInertia: 4e-6,
  dragBrake: 0.12,
  heat: 0.04,
  cooling: 0.016,
  ...v,
});

export const nitro = (v: Partial<NitroSpec> & Pick<NitroSpec, 'name' | 'ratios'>): NitroSpec => ({
  type: 'nitro',
  idleRpm: 7000,
  peakRpm: 27000,
  maxRpm: 35000,
  peakTorque: 0.15,
  lag: 0.065,
  crankInertia: 8e-6,
  clutchRpm: 12500,
  shiftRpm: 28500,
  tankMass: 0.11,
  burn: 0.0066,
  heat: 0.045,
  cooling: 0.016,
  ...v,
});
