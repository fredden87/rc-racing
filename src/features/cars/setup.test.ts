import { describe, expect, it } from 'vitest';
import type { CarSetup } from './index';
import { carById, defaultSetup, powertrainSpec } from './index';
import { createPowertrain } from '@/features/powertrain';
import { FIXED_DT } from '@/shared';

describe('drag brake', () => {
  const spec = carById('quadrel');
  /** Torque on the wheels, N m, just after the driver lifts at speed. */
  const lift = (dragBrake: CarSetup['dragBrake']): number => {
    const motor = createPowertrain(powertrainSpec(spec, 'electric', { ...defaultSetup(spec), dragBrake }));
    const out = { torque: 0, inertia: 0 };
    motor.step(FIXED_DT, 0, 0, 150, out);
    return out.torque;
  };

  it('goes from free rolling to twice the kit', () => {
    expect(lift(-1)).toBeCloseTo(0);
    expect(lift(0)).toBeLessThan(0);
    expect(lift(1)).toBeCloseTo(lift(0) * 2, 4);
  });

  it('leaves the nitro engine alone', () => {
    const kit = defaultSetup(spec);
    expect(powertrainSpec(spec, 'nitro', { ...kit, dragBrake: 1 })).toEqual(powertrainSpec(spec, 'nitro', kit));
  });
});
