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
  heat: 0.023,
  cooling: 0.0055,
  ...v,
});

export const nitro = (v: Partial<NitroSpec> & Pick<NitroSpec, 'name' | 'ratios'>): NitroSpec => ({
  type: 'nitro',
  idleRpm: 7000,
  peakRpm: 27000,
  maxRpm: 35000,
  peakTorque: 0.158,
  lag: 0.052,
  crankInertia: 5e-6,
  clutchRpm: 12500,
  shiftRpm: 28500,
  tankMass: 0.11,
  burn: 0.0076,
  heat: 0.022,
  cooling: 0.0065,
  ...v,
});
