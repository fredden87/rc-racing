import { describe, expect, it } from 'vitest';
import { scaleFor } from './scale';

describe('the size of text and displays', () => {
  it('grows with a large window, by its shorter side', () => {
    expect(scaleFor(1920, 1080, 'normal')).toBe(1);
    expect(scaleFor(2560, 1440, 'normal')).toBeCloseTo(4 / 3);
    expect(scaleFor(3840, 2160, 'normal')).toBe(2);
    expect(scaleFor(3440, 1080, 'normal')).toBe(1);
  });

  it('grows further on request, as far as there is room', () => {
    expect(scaleFor(1920, 1080, 'large')).toBeCloseTo(1.2);
    expect(scaleFor(1280, 720, 'largest')).toBeCloseTo(1.125);
    for (const [w, h] of [[844, 390], [390, 844], [960, 540]] as const) expect(scaleFor(w, h, 'largest')).toBe(1);
  });
});
