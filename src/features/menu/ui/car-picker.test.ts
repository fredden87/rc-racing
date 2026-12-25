import { describe, expect, it } from 'vitest';
import { rowsOf } from './car-picker';

describe('the buttons of the cars', () => {
  it('stand in rows of up to three, none of them alone below the others', () => {
    for (let n = 2; n <= 12; n++) {
      const cars = Array.from({ length: n }, (_, i) => i);
      const rows = rowsOf(cars);
      expect(rows.flat()).toEqual(cars);
      for (const row of rows) {
        expect(row.length).toBeGreaterThan(1);
        expect(row.length).toBeLessThan(4);
      }
    }
  });
});
