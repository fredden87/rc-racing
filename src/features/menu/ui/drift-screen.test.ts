import { describe, expect, it } from 'vitest';
import type { DriftLap } from '@/features/race';
import { driftVerdict } from './drift-screen';

const lap = (points: number, line: number, angle: number, style: number, spoiled: DriftLap['spoiled'] = null): DriftLap => ({ marks: [], line, angle, style, near: null, points, spoiled });

describe('what is said after a drift run', () => {
  it('names what cost the best lap the most points, whatever the others were like', () => {
    expect(driftVerdict([lap(40, 0.9, 0.1, 0.1), lap(60, 0.3, 0.9, 0.9)], 4)).toContain('posts');
    expect(driftVerdict([lap(70, 0.9, 0.3, 0.9)], 4)).toContain('wheel over');
    expect(driftVerdict([lap(75, 0.95, 0.95, 0.2)], 4)).toContain('One drift');
  });

  it('knows a spoiled run from a tidy one, and the best of the club', () => {
    expect(driftVerdict([lap(0, 0.5, 0.5, 0, 'spin'), lap(0, 0.5, 0.5, 0, 'hand')], 6)).toContain('spoiled');
    expect(driftVerdict([lap(0, 0, 0, 0)], 6)).toContain('Tidy');
    expect(driftVerdict([lap(97, 0.97, 0.97, 0.97)], 1)).toContain('Nobody');
    expect(driftVerdict([], 6)).toContain('clock');
  });
});
