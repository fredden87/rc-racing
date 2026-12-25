import { describe, expect, it } from 'vitest';
import type { CarSetup } from './index';
import { carById, defaultSetup, powertrainSpec, ruggedGrip, setupGrip, vehicleParams } from './index';
import { createPowertrain } from '@/features/powertrain';
import { surfaceIndex } from '@/features/surfaces';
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

describe('the tune', () => {
  const spec = carById('quadrel');
  const kit = defaultSetup(spec);

  it('trades power against heat, and only for the motor it belongs to', () => {
    const kv = (timing: number): readonly [number, number] => {
      const m = powertrainSpec(spec, 'electric', { ...kit, timing });
      return m.type === 'electric' ? [m.kv, m.heat] : [0, 0];
    };
    const pull = (needle: number): readonly [number, number, number] => {
      const m = powertrainSpec(spec, 'nitro', { ...kit, needle });
      return m.type === 'nitro' ? [m.peakTorque, m.heat, m.burn] : [0, 0, 0];
    };
    for (const i of [0, 1] as const) {
      expect(kv(1)[i]).toBeGreaterThan(kv(0)[i]);
      expect(kv(-1)[i]).toBeLessThan(kv(0)[i]);
      expect(pull(1)[i]).toBeGreaterThan(pull(0)[i]);
      expect(pull(-1)[i]).toBeLessThan(pull(0)[i]);
    }
    expect(pull(1)[2]).toBeLessThan(pull(-1)[2]);
    expect(powertrainSpec(spec, 'nitro', { ...kit, timing: 1 })).toEqual(powertrainSpec(spec, 'nitro', kit));
    expect(powertrainSpec(spec, 'electric', { ...kit, needle: 1 })).toEqual(powertrainSpec(spec, 'electric', kit));
  });
});

describe('springs and ride height', () => {
  const kit = defaultSetup(carById('quadrel'));
  const grip = (surface: 'carpet' | 'clay' | 'sand', change: Partial<CarSetup>): number => setupGrip({ ...kit, ...change })[surfaceIndex(surface)] ?? 0;

  it('leave the kit setup as it is', () => {
    expect([...setupGrip(kit)].every((g) => g === 1)).toBe(true);
  });

  it('want stiff and low on carpet, soft and high in sand', () => {
    for (const [surface, way] of [['carpet', 1], ['sand', -1]] as const) {
      expect(grip(surface, { stiffness: 0.7 * way, rideHeight: -0.7 * way })).toBeGreaterThan(1.03);
      expect(grip(surface, { stiffness: -0.7 * way, rideHeight: 0.7 * way })).toBeLessThan(0.95);
    }
  });

  it('have no extreme that is best on clay', () => {
    for (const value of [-1, 1]) {
      expect(grip('clay', { stiffness: value })).toBeLessThan(1);
      expect(grip('clay', { rideHeight: value })).toBeLessThan(1);
    }
  });
});

describe('the class of car', () => {
  const grip = (id: string, surface: 'clay' | 'gravel' | 'asphalt'): number => {
    const spec = carById(id);
    return vehicleParams(spec, 'electric', { ...defaultSetup(spec), tire: 'block' }).tires.table[surfaceIndex(surface)] ?? 0;
  };

  it('decides how much grip is left in the ruts, and on clay for road cars only', () => {
    expect(grip('needle', 'gravel')).toBeLessThan(grip('quadrel', 'gravel') * 0.97);
    expect(grip('brackish', 'gravel')).toBeGreaterThan(grip('quadrel', 'gravel') * 1.02);
    expect(grip('thunderbox', 'gravel')).toBeGreaterThan(grip('brackish', 'gravel') * 1.02);
    // The first car is the reference the surfaces are written for.
    expect([...ruggedGrip(carById('skitter'))].every((g) => g === 1)).toBe(true);
    expect(grip('quadrel', 'clay')).toBeCloseTo(grip('thunderbox', 'clay'), 5);
    expect(grip('needle', 'clay')).toBeLessThan(grip('quadrel', 'clay') * 0.96);
    expect(grip('needle', 'asphalt')).toBeCloseTo(grip('quadrel', 'asphalt'), 5);
  });
});
