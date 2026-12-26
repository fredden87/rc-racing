import { describe, expect, it } from 'vitest';
import { createClearance } from './clearance';
import { buildTrack, MIRRORED, podiumOf, TRACKS } from './index';

describe.each([...TRACKS, ...MIRRORED].map((def) => [def.id, def] as const))('what stands around %s', (_, def) => {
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
      const around = track.barriers.all.filter((b) => b.top < 10 && Math.hypot((b.ax + b.bx) / 2 - f.x, (b.az + b.bz) / 2 - f.z) < f.room);
      if (f.kind === 'tent') expect(around).toHaveLength(0);
      else expect(around.length).toBeGreaterThanOrEqual(4);
    }
  });

  it('has a podium outside the lap, off everybody else\'s ground, with the winner highest in the middle', () => {
    const spot = furniture.find((f) => f.kind === 'podium');
    const podium = podiumOf(track);
    if (!spot || !podium) throw new Error('no podium');
    const { offset } = track.center.project(spot.x, spot.z, { s: 0, offset: 0, distance: 0 });
    expect(def.anticlockwise ? -offset : offset).toBeGreaterThan(0);
    for (const f of furniture) if (f !== spot) expect(Math.hypot(f.x - spot.x, f.z - spot.z)).toBeGreaterThanOrEqual(f.room + spot.room);
    const [first, second, third] = podium.steps;
    if (!first || !second || !third) throw new Error('three steps');
    expect(first.y).toBeGreaterThan(second.y);
    expect(second.y).toBeGreaterThan(third.y);
    expect(Math.hypot(second.x - third.x, second.z - third.z)).toBeGreaterThan(Math.hypot(first.x - third.x, first.z - third.z));
  });
});
