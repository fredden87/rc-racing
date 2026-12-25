import { describe, expect, it } from 'vitest';
import { isLight } from './colour';

describe('isLight', () => {
  it('tells paint that takes dark lettering from paint that takes white', () => {
    for (const light of ['#ffffff', '#ece8df', '#f2b705', '#8fd3b6']) expect(isLight(light), light).toBe(true);
    for (const dark of ['#000000', '#1c5fa8', '#d8231f', '#23563f']) expect(isLight(dark), dark).toBe(false);
  });
});
