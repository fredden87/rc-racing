import { describe, expect, it } from 'vitest';
import { createScuffs, PATCHES } from './scuffs';

const worn = (patches: Float32Array): number[] => Array.from({ length: PATCHES }, (_, i) => patches[i * 4 + 3] as number).filter((w) => w > 0);

describe('a scraped shell', () => {
  it('wears one place more and more, but never past worn out', () => {
    const { patches, wear } = createScuffs();
    for (let i = 0; i < 50; i++) wear(0.1 + (i % 3) * 0.005, 0.1, 0.2, 0.2);
    expect(worn(patches)).toHaveLength(1);
    expect(worn(patches)[0]).toBeGreaterThan(0.95);
    expect(worn(patches)[0]).toBeLessThanOrEqual(1);
    expect(patches[0]).toBeGreaterThan(0.099);
    expect(patches[0]).toBeLessThan(0.111);
  });

  it('keeps the worst patches when it has no room for another', () => {
    const { patches, wear } = createScuffs();
    for (let i = 0; i < PATCHES; i++) expect(wear(i, 0, 0, 0.2 + i * 0.05)).toBe(true);
    expect(wear(20, 0, 0, 0.1)).toBe(false);
    expect(wear(21, 0, 0, 0.5)).toBe(true);
    expect(worn(patches)).toHaveLength(PATCHES);
    expect(patches[0]).toBe(21);
  });

  it('takes no notice of a touch without force', () => {
    const { patches, wear } = createScuffs();
    expect(wear(0, 0, 0, 0)).toBe(false);
    expect(worn(patches)).toHaveLength(0);
  });
});
