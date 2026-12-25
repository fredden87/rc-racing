import { describe, expect, it } from 'vitest';
import type { SurfaceId } from './index';
import { surfaceIndex, tireGripTable, wetnessAt } from './index';

const grip = (tire: 'pin' | 'block' | 'slick', surface: SurfaceId, weather: 'dry' | 'wet'): number => tireGripTable(tire, wetnessAt(weather, 0))[surfaceIndex(surface)] ?? 0;

describe('rain', () => {
  it('takes grip away on everything hard, most of all from a slick', () => {
    for (const surface of ['clay', 'asphalt', 'wood'] as const) {
      for (const tire of ['pin', 'block', 'slick'] as const) expect(grip(tire, surface, 'wet')).toBeLessThan(grip(tire, surface, 'dry'));
      expect(grip('slick', surface, 'wet')).toBeLessThan(grip('pin', surface, 'wet'));
      expect(grip('slick', surface, 'wet')).toBeLessThan(grip('block', surface, 'wet'));
    }
  });

  it('turns clay over from pins to blocks and asphalt from slicks to pins', () => {
    expect(grip('pin', 'clay', 'dry')).toBeGreaterThan(grip('block', 'clay', 'dry'));
    expect(grip('block', 'clay', 'wet')).toBeGreaterThan(grip('pin', 'clay', 'wet'));
    expect(grip('slick', 'asphalt', 'dry')).toBeGreaterThan(grip('pin', 'asphalt', 'dry'));
    expect(grip('pin', 'asphalt', 'wet')).toBeGreaterThan(grip('slick', 'asphalt', 'wet'));
  });

  it('hides the polished line under fresh snow, which blocks dig through best', () => {
    for (const tire of ['pin', 'block', 'slick'] as const) for (const surface of ['snow', 'ice', 'powder'] as const) expect(grip(tire, surface, 'wet')).toBeLessThan(grip(tire, surface, 'dry'));
    const left = (tire: 'pin' | 'block' | 'slick'): number => grip(tire, 'snow', 'wet') / grip(tire, 'snow', 'dry');
    expect(left('block')).toBeGreaterThan(left('pin'));
    expect(left('pin')).toBeGreaterThan(left('slick'));
  });

  it('packs sand down', () => {
    for (const tire of ['pin', 'block'] as const) expect(grip(tire, 'sand', 'wet')).toBeGreaterThan(grip(tire, 'sand', 'dry'));
  });
});
