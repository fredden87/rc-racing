import { describe, expect, it } from 'vitest';
import type { LinePoint } from '@/features/tracks';
import { buildTrack, trackById } from '@/features/tracks';
import { gazeInto } from './gaze';

const track = buildTrack(trackById('foxhole'));
const at = (s: number): LinePoint => track.center.at(s, { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 });

describe('the eyes of the chase camera', () => {
  it('look into the bend, a little and to the right side', () => {
    let bends = 0;
    for (let s = 0; s < track.center.length; s += 1) {
      const here = at(s);
      const ahead = at((s + 4) % track.center.length);
      const heading = Math.atan2(here.tx, here.tz);
      const turn = gazeInto(track, here, s, 4, heading);
      expect(Math.abs(turn)).toBeLessThanOrEqual(0.42);
      // Left of travel is (tz, -tx).
      const left = (ahead.x - here.x) * here.tz - (ahead.z - here.z) * here.tx;
      if (Math.abs(left) < 0.8) continue;
      bends++;
      expect(Math.sign(turn)).toBe(Math.sign(left));
    }
    expect(bends).toBeGreaterThan(20);
  });

  it('stay with a car that points the wrong way', () => {
    const here = at(20);
    expect(gazeInto(track, here, 20, 4, Math.atan2(-here.tx, -here.tz))).toBe(0);
  });
});
