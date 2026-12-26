import { afterEach, describe, expect, it } from 'vitest';
import { setSpeedUnit, speedNumber, speedText } from './index';

describe('speeds', () => {
  afterEach(() => setSpeedUnit('kmh'));

  it('are read in the unit chosen', () => {
    expect(speedText(10)).toBe('36 km/h');
    setSpeedUnit('mph');
    expect(speedText(10)).toBe('22 mph');
    expect(speedNumber(0)).toBe(0);
  });
});
