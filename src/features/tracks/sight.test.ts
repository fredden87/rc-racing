import { describe, expect, it } from 'vitest';
import { buildTrack, MIRRORED, standEyes, TRACKS } from './index';
import { createSight } from './sight';

describe.each([...TRACKS, ...MIRRORED].map((def) => [def.id, def] as const))('the view from the stand at %s', (_, def) => {
  const track = buildTrack(def);
  const hides = createSight(track);
  const eye = standEyes(track);
  const at = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };

  it('is from above the floor of the stand', () => {
    expect(eye.y - track.ground.heightAt(eye.x, eye.z)).toBeGreaterThan(def.stand.height + 0.9);
  });

  it('is blocked by what stands just before the track, and not by what stands behind it or lies flat', () => {
    // The far side of the lap: whatever stands beyond it cannot be in the way.
    let far = 0;
    let away = 0;
    for (let s = 0; s < track.center.length; s += 1) {
      track.center.at(s, at);
      const d = Math.hypot(at.x - eye.x, at.z - eye.z);
      if (d > away) [away, far] = [d, s];
    }
    track.center.at(far, at);
    const [ux, uz] = [(at.x - eye.x) / away, (at.z - eye.z) / away];
    const before = hides(at.x - ux * 2.5, at.z - uz * 2.5, 0.5, 1.75);
    expect(before).toBeGreaterThan(0.2);
    expect(hides(at.x - ux * 2.5, at.z - uz * 2.5, 0.5, 4)).toBeGreaterThanOrEqual(before);
    expect(hides(at.x + ux * 6, at.z + uz * 6, 0.5, 1.75)).toBe(0);
    expect(hides(at.x - ux * 2.5, at.z - uz * 2.5, 0.5, 0.05)).toBeLessThan(before);
  });

  it('is blocked by a marshal for a tenth of a second at racing speed at most', () => {
    const hidden = track.marshals.map((m) => hides(m.x, m.z, 0.25, 1.75));
    expect(Math.max(...hidden)).toBeLessThan(1.2);
    expect(hidden.reduce((a, b) => a + b, 0) / hidden.length).toBeLessThan(0.6);
  });

  it('is not blocked by the tents of the club, nor by the wall of the podium', () => {
    for (const f of track.furniture) if (f.kind === 'tent' || f.kind === 'podium') expect(hides(f.x, f.z, 1.4, 2.7)).toBeLessThan(0.5);
  });
});
