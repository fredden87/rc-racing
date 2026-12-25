import { describe, expect, it } from 'vitest';
import { createClearance } from './clearance';
import { buildTrack, TRACKS } from './index';

describe.each(TRACKS.map((def) => [def.id, def] as const))('what stands around %s', (_, def) => {
  const track = buildTrack(def);
  const { furniture, venue, marshals } = track;
  const clearance = createClearance(track.center, track.pit);

  it('is there, inside the fence, off the track and out of the pit lane', () => {
    expect(furniture.length).toBeGreaterThanOrEqual(10);
    for (const f of furniture) {
      expect(clearance(f.x, f.z)).toBeGreaterThan(f.room);
      expect(f.x - f.room).toBeGreaterThan(venue.x0);
      expect(f.x + f.room).toBeLessThan(venue.x1);
      expect(f.z - f.room).toBeGreaterThan(venue.z0);
      expect(f.z + f.room).toBeLessThan(venue.z1);
    }
  });

  it('leaves the marshals their posts, and is the same every time', () => {
    for (const f of furniture) for (const m of marshals) expect(Math.hypot(f.x - m.x, f.z - m.z)).toBeGreaterThan(f.room);
    expect(buildTrack(def).furniture).toEqual(furniture);
  });

  it('is in the way of a car, all but the tents', () => {
    for (const f of furniture) {
      const around = track.barriers.near(f.x, f.z).filter((b) => b.top < 10 && Math.hypot((b.ax + b.bx) / 2 - f.x, (b.az + b.bz) / 2 - f.z) < f.room);
      if (f.kind === 'tent') expect(around).toHaveLength(0);
      else expect(around.length).toBeGreaterThanOrEqual(4);
    }
  });
});
