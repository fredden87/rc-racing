import { describe, expect, it } from 'vitest';
import { clubPace } from '@/features/ai-drivers';
import { buildCar, carById, defaultSetup } from '@/features/cars';
import type { LinePoint, Projection } from '@/features/tracks';
import { buildTrack, TRACKS } from '@/features/tracks';
import { paintDashes, showsLine } from './line';

describe('the racing line on the ground', () => {
  it('is there for newcomers, unless asked for or switched off', () => {
    expect(showsLine('easy', { mode: 'quick', difficulty: 'easy' })).toBe(true);
    expect(showsLine('easy', { mode: 'quick', difficulty: 'medium' })).toBe(false);
    expect(showsLine('easy', { mode: 'practice', difficulty: 'hard' })).toBe(true);
    expect(showsLine('easy', { mode: 'trial', difficulty: 'easy' })).toBe(false);
    expect(showsLine('on', { mode: 'trial', difficulty: 'hard' })).toBe(true);
    expect(showsLine('off', { mode: 'practice', difficulty: 'easy' })).toBe(false);
  });

  it('stays on every track, just above the ground, and slows down for the bends', () => {
    const spec = carById('skitter');
    for (const def of TRACKS) {
      const track = buildTrack(def);
      const car = buildCar(spec, 'electric', defaultSetup(spec), track.ground, track.barriers);
      const { positions, speed, at, count, indices } = paintDashes(track, clubPace(track, car));
      expect(count).toBeGreaterThan(100);
      const on: Projection = { s: 0, offset: 0, distance: 0 };
      const edge: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
      for (let i = 0; i < at.length; i++) {
        const [x = 0, y = 0, z = 0] = positions.subarray(i * 3, i * 3 + 3);
        track.center.project(x, z, on, at[i]);
        // Against the edge right there: a track is wider in some places than in others.
        expect(Math.abs(on.offset), `${def.id} at ${on.s.toFixed(1)}`).toBeLessThan(track.center.at(on.s, edge).half - 0.05);
        expect(y - track.ground.heightAt(x, z)).toBeCloseTo(0.012, 3);
      }
      // Seen from above, or it would not be seen at all.
      const corner = (k: number): [number, number] => [positions[(indices[k] ?? 0) * 3] ?? 0, positions[(indices[k] ?? 0) * 3 + 2] ?? 0];
      for (let k = 0; k < indices.length; k += 3) {
        const [a, b, c] = [corner(k), corner(k + 1), corner(k + 2)];
        expect((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1])).toBeGreaterThan(0);
      }
      expect(Math.min(...speed)).toBeGreaterThan(1);
      expect(Math.min(...speed)).toBeLessThan(Math.max(...speed) * 0.6);
    }
  });
});
