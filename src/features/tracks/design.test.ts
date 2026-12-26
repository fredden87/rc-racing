import { describe, expect, it } from 'vitest';
import { wrap } from '@/shared';
import { buildTrack, drawLayout, findTrack, ownTracks, setOwnTracks, survey, trackById, TRACKS } from './index';
import type { DesignPoint, TrackDesign } from './index';

const design = (points: readonly DesignPoint[], obstacles: TrackDesign['obstacles'] = []): TrackDesign => ({ id: 'own-1', name: 'Test', ground: 'foxhole', points, obstacles });
/** Two straights along x with a bend at each end. Point 2 lies in the middle of the upper one, point 9 in that of the lower one. */
const oval = (half: number, deep: number): DesignPoint[] => {
  const side = [-half, -half / 2, 0, half / 2, half];
  const r = deep / 2;
  const q = r * Math.SQRT1_2;
  return [...side.map((x) => ({ x, z: 0 })), { x: half + q, z: r - q }, { x: half + r, z: r }, { x: half + q, z: r + q }, ...[...side].reverse().map((x) => ({ x, z: deep })), { x: -half - q, z: r + q }, { x: -half - r, z: r }, { x: -half - q, z: r - q }];
};
const texts = (d: TrackDesign): string => survey(d).faults.map((f) => f.text).join(' ');

describe('a layout of your own', () => {
  it('gets a lower jump where a bend follows soon after a fast straight', () => {
    // The lower straight, driven from point 8 to point 12: early on it there is room to land, at its end there is not.
    const jump = (half: number, at: number) => {
      const { def, lowered, faults } = survey(design(oval(half, 12), [{ kind: 'tabletop', at }]));
      expect(faults).toEqual([]);
      return { height: def.features.flatMap((f) => (f.kind === 'tabletop' ? [f.height] : []))[0] ?? 0, lowered };
    };
    const early = jump(16, 8.6);
    const late = jump(16, 10.9);
    expect(early).toEqual({ height: 0.36, lowered: 0 });
    expect(late.lowered).toBe(1);
    expect(late.height).toBeLessThan(0.3);
    expect(late.height).toBeGreaterThan(0.1);
  });

  it('is banked no steeper than a car can follow off the end of the bend', () => {
    for (let seed = 0; seed < 12; seed++) {
      const track = buildTrack(survey(drawLayout('own-9', 'Drawn', 'foxhole', seed)).def);
      for (const f of track.def.features) {
        if (f.kind !== 'berm') continue;
        const count = track.def.nodes.length;
        // Counted in points, which lie some 4 m apart: a bank of a single point or two has to stay low.
        if (wrap(f.to - f.at, count) < 1) expect(f.height).toBeLessThan(0.26);
        expect(f.height).toBeGreaterThan(0);
      }
    }
  });

  it('has nothing wrong with a plain oval, and gets its start, pits and stand', () => {
    const { def, faults, length } = survey(design(oval(14, 12)));
    expect(faults).toEqual([]);
    expect(length).toBeGreaterThan(90);
    const track = buildTrack(def);
    const at = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
    track.center.at(track.startS, at);
    // Along x with the drivers in front, as on every ground of the club.
    expect(at.tx).toBeGreaterThan(0.99);
    expect(def.stand.z).toBeLessThan(at.z - 5);
    expect(wrap(track.pit.exit - track.pit.entry, length)).toBeGreaterThan(14);
    expect(wrap(track.startS - track.pit.entry, length)).toBeLessThan(wrap(track.pit.exit - track.pit.entry, length));
  });

  it('is raced clockwise however it is drawn or turned', () => {
    const points = oval(14, 12);
    const tilted = points.map(({ x, z }) => ({ x: x * 0.6 - z * 0.8 + 5, z: x * 0.8 + z * 0.6 - 3 }));
    for (const way of [points, [...points].reverse(), tilted]) {
      const { def, faults } = survey(design(way));
      expect(faults).toEqual([]);
      const area = def.nodes.reduce((sum, a, i) => {
        const b = def.nodes[(i + 1) % def.nodes.length] ?? a;
        return sum + a.x * b.z - b.x * a.z;
      }, 0);
      expect(area).toBeGreaterThan(0);
    }
    // An obstacle stays where it was drawn.
    const there = survey(design(points, [{ kind: 'tabletop', at: 9.4 }])).def;
    const back = survey(design([...points].reverse(), [{ kind: 'tabletop', at: points.length - 1 - 9.4 }])).def;
    expect(back.features[0]?.at).toBeCloseTo(there.features[0]?.at ?? 0, 6);
  });

  it('says what is wrong, and where', () => {
    expect(texts(design(oval(7, 9)))).toContain('too short');
    expect(texts(design(oval(30, 30)))).toMatch(/too long.*too much ground/);
    expect(texts(design(oval(20, 3.5)))).toMatch(/too tight/);
    const pinched = oval(14, 12).map((p, i) => (i === 10 ? { x: p.x, z: 3 } : p));
    expect(texts(design(pinched))).toContain('too close together');
    const crossed = oval(14, 12).map((p, i, all) => (i >= 8 && i <= 12 ? { x: all[20 - i]?.x ?? 0, z: p.z } : p));
    expect(survey(design(crossed)).faults.length).toBeGreaterThan(0);
    const wiggly = Array.from({ length: 16 }, (_, i) => {
      const a = (i / 8) * Math.PI;
      const r = i % 2 ? 19 : 15;
      return { x: r * Math.cos(a), z: r * 0.8 * Math.sin(a) };
    });
    expect(texts(design(wiggly))).toContain('without a bend');
    const { faults } = survey(design(oval(14, 12), [{ kind: 'tabletop', at: 6 }]));
    expect(faults[0]?.text).toContain('straight landing');
    expect(faults[0]?.at?.x).toBeGreaterThan(14);
  });

  it('keeps the start straight free, and the obstacles apart', () => {
    expect(texts(design(oval(14, 12), [{ kind: 'kicker', at: 2 }]))).toContain('start straight');
    expect(texts(design(oval(14, 12), [{ kind: 'tabletop', at: 9.2 }, { kind: 'double', at: 9.6 }]))).toContain('too close together');
  });

  it('is found by its id like any other track, but is none of the catalog', () => {
    const { def } = survey(design(oval(14, 12)));
    expect(findTrack('own-1')).toBeNull();
    setOwnTracks([def]);
    expect(trackById('own-1')).toBe(def);
    expect(TRACKS).not.toContain(def);
    setOwnTracks([]);
    expect(ownTracks()).toEqual([]);
    expect(() => trackById('own-1')).toThrow();
  });

  it.each(TRACKS.map((t) => [t.id]))('can be drawn for you on the ground of %s', (ground) => {
    const shapes = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const drawn = drawLayout('own-7', 'Drawn', ground, seed);
      expect(survey(drawn).faults).toEqual([]);
      expect(drawn.points.length).toBeLessThanOrEqual(48);
      shapes.add(JSON.stringify(drawn.points));
    }
    expect(shapes.size).toBe(12);
    expect(drawLayout('own-7', 'Drawn', ground, 3)).toEqual(drawLayout('own-7', 'Drawn', ground, 3));
  });
});
