import { afterEach, describe, expect, it } from 'vitest';
import { distanceText, setSpeedUnit, speedNumber, speedText } from './index';

describe('speeds', () => {
  afterEach(() => setSpeedUnit('kmh'));

  it('are read in the unit chosen', () => {
    expect(speedText(10)).toBe('36 km/h');
    setSpeedUnit('mph');
    expect(speedText(10)).toBe('22 mph');
    expect(speedNumber(0)).toBe(0);
  });

  it('take the distances with them', () => {
    expect(distanceText(42_195)).toBe('42.2 km');
    setSpeedUnit('mph');
    expect(distanceText(42_195)).toBe('26.2 miles');
  });
});
