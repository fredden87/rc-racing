import { describe, expect, it } from 'vitest';
import { wrap } from '@/shared';
import { surfaceIndex } from '@/features/surfaces';
import { featureSpans } from './line';
import { baseOf, buildTrack, indoors, isInfield, MIRRORED, TRACKS, trackById, weathersOf } from './index';
import type { LinePoint, Projection, Track } from './index';

const linePoint = (): LinePoint => ({ x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 });
const projection = (): Projection => ({ s: 0, offset: 0, distance: 0 });

/** The centre line sampled every `spacing` metres. */
const sample = (track: Track, spacing: number): (LinePoint & { s: number })[] => {
  const n = Math.round(track.center.length / spacing);
  return Array.from({ length: n }, (_, i) => {
    const s = (i * track.center.length) / n;
    return { ...track.center.at(s, linePoint()), s };
  });
};

/** Stretches with next to no curvature, longest first. */
const straights = (track: Track): { from: number; length: number }[] => {
  const spacing = 0.2;
  const points = sample(track, spacing);
  const bent = points.findIndex((p) => Math.abs(p.curvature) > 0.08);
  const out: { from: number; length: number }[] = [];
  let run: { from: number; length: number } | null = null;
  for (let i = 1; i <= points.length; i++) {
    const p = points[(bent + i) % points.length] as LinePoint & { s: number };
    if (Math.abs(p.curvature) <= 0.08) {
      if (!run) out.push((run = { from: p.s, length: 0 }));
      run.length += spacing;
    } else run = null;
  }
  return out.sort((a, b) => b.length - a.length);
};

const segmentDistance = (x: number, z: number, ax: number, az: number, bx: number, bz: number): number => {
  const ex = bx - ax;
  const ez = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
  return Math.hypot(x - ax - ex * t, z - az - ez * t);
};

describe('track catalog', () => {
  it('holds the eleven venues under their ids', () => {
    expect(TRACKS.map((t) => t.id).sort()).toEqual(['backyard', 'boxwood', 'ferrisbowl', 'foxhole', 'kettledrum', 'lanternfield', 'larchhollow', 'levelnine', 'quayside', 'saltpan', 'touchline']);
    for (const def of TRACKS) expect(trackById(def.id)).toBe(def);
    expect(() => trackById('nowhere')).toThrow();
  });

  it('offers short, normal and long races at sensible times of day', () => {
    for (const { laps, times } of TRACKS) {
      expect(laps.short).toBeLessThan(laps.normal);
      expect(laps.normal).toBeLessThan(laps.long);
      expect(laps.long).toBeGreaterThanOrEqual(20);
      expect(times.length).toBeGreaterThan(0);
    }
    expect(trackById('lanternfield').times[0]).toBe('night');
  });

  it('has weather everywhere but under a roof', () => {
    expect(TRACKS.filter((t) => indoors(t.venue)).map((t) => t.id)).toEqual(['boxwood', 'kettledrum']);
    for (const t of TRACKS) expect(weathersOf(t).length > 1).toBe(!indoors(t.venue));
  });
});

describe.each([...TRACKS, ...MIRRORED].map((def) => [def.id, def] as const))('track %s', (_, def) => {
  const track = buildTrack(def);
  const { length } = track.center;
  const walls = track.edging;
  const clearOfWalls = (x: number, z: number): number => Math.min(...walls.map((b) => segmentDistance(x, z, b.ax, b.az, b.bx, b.bz)));

  it('stops a car where the fence or wall around the ground is drawn, not behind it', () => {
    const sides = track.barriers.all.filter((b) => b.top >= 10);
    expect(sides).toHaveLength(4);
    for (const x of sides.flatMap((b) => [b.ax, b.bx])) {
      expect(x).toBeGreaterThan(track.venue.x0);
      expect(x).toBeLessThan(track.venue.x1);
    }
    for (const z of sides.flatMap((b) => [b.az, b.bz])) {
      expect(z).toBeGreaterThan(track.venue.z0);
      expect(z).toBeLessThan(track.venue.z1);
    }
  });

  it('is a closed loop of racing length and legal width', () => {
    expect(length).toBeGreaterThanOrEqual(95);
    expect(length).toBeLessThanOrEqual(190);
    const start = track.center.at(0, linePoint());
    const end = track.center.at(length - 0.01, linePoint());
    expect(Math.hypot(start.x - end.x, start.z - end.z)).toBeLessThan(0.05);
    const narrowest = def.surface === 'carpet' ? 2.44 : 3;
    for (const p of sample(track, 0.5)) {
      expect(p.half * 2).toBeGreaterThanOrEqual(narrowest - 1e-6);
      expect(p.half * 2).toBeLessThanOrEqual(4 + 1e-6);
    }
    // Three metres or more from the line to the first turn.
    for (let d = 0; d < 4; d += 0.5) expect(track.center.at(track.startS + d, linePoint()).half * 2).toBeGreaterThanOrEqual(3 - 1e-6);
  });

  it('runs clockwise seen from above, but for ovals and mirrored tracks', () => {
    // With x to the right and z towards the viewer's feet, a clockwise lap has positive area here.
    const points = sample(track, 0.5);
    let area = 0;
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length] as LinePoint;
      area += a.x * b.z - b.x * a.z;
    });
    expect(def.anticlockwise ? -area : area).toBeGreaterThan(0);
  });

  it('stays within 50 m of the drivers stand, which stands clear of it', () => {
    for (const p of sample(track, 1)) expect(Math.hypot(p.x - def.stand.x, p.z - def.stand.z)).toBeLessThanOrEqual(50);
    const near = track.center.project(def.stand.x, def.stand.z, projection());
    expect(near.distance).toBeGreaterThan(track.center.at(near.s, linePoint()).half + 2.5);
  });

  it('keeps its sections apart', () => {
    const points = sample(track, 0.3);
    let gap = Infinity;
    for (let i = 0; i < points.length; i++)
      for (let j = i + 1; j < points.length; j++) {
        const a = points[i] as LinePoint & { s: number };
        const b = points[j] as LinePoint & { s: number };
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        const along = Math.min(b.s - a.s, length - (b.s - a.s));
        // Neighbours round a corner are the same lane, not two lanes.
        if (along < 7 || along < 1.8 * d + 2.5) continue;
        gap = Math.min(gap, d - a.half - b.half);
      }
    expect(gap).toBeGreaterThanOrEqual(0.8);
  });

  it('starts on the longest straight', () => {
    const longest = straights(track)[0];
    expect(longest).toBeDefined();
    if (!longest) return;
    expect(longest.length).toBeGreaterThanOrEqual(12);
    const onIt = (s: number): boolean => wrap(s - longest.from, length) <= longest.length + 0.4;
    expect(onIt(track.startS)).toBe(true);
    for (const slot of track.grid) expect(onIt(track.center.project(slot.x, slot.z, projection()).s)).toBe(true);
  });

  it('puts every grid slot on drivable ground', () => {
    expect(track.grid).toHaveLength(6);
    for (const slot of track.grid) {
      const at = track.center.project(slot.x, slot.z, projection());
      expect(Math.abs(at.offset)).toBeLessThan(track.center.at(at.s, linePoint()).half - 0.2);
      expect(clearOfWalls(slot.x, slot.z)).toBeGreaterThan(0.25);
    }
  });

  it('has a pit lane with room and reachable boxes beside the straight', () => {
    const { pit } = track;
    expect(wrap(pit.exit - pit.entry, length)).toBeGreaterThanOrEqual(14);
    expect(pit.boxes).toHaveLength(6);
    for (const box of pit.boxes) {
      const half = track.center.at(box.s, linePoint()).half;
      const at = track.center.project(box.x, box.z, projection(), box.s);
      expect(at.offset * pit.side).toBeGreaterThan(half + 0.4);
      expect(clearOfWalls(box.x, box.z)).toBeGreaterThan(0.25);
      expect(track.ground.sample(box.x, box.z, { height: 0, normal: { x: 0, y: 1, z: 0 }, surface: 0 }).surface).toBe(surfaceIndex(def.surface));
    }
  });

  it('keeps the racing line inside the track', () => {
    for (let s = 0; s < length; s += 0.25) expect(Math.abs(track.racing.offsetAt(s))).toBeLessThan(track.center.at(s, linePoint()).half - 0.1);
  });

  it('lays timing gates in order from the start line', () => {
    expect(track.checkpoints.length).toBeGreaterThanOrEqual(8);
    expect(track.checkpoints[0]).toBeCloseTo(track.startS);
    const run = track.checkpoints.map((s) => wrap(s - track.startS, length));
    for (let i = 1; i < run.length; i++) expect(run[i]).toBeGreaterThan(run[i - 1] as number);
  });

  it('builds no barrier across the track', () => {
    const at = projection();
    for (const b of walls)
      for (const t of [0, 0.5, 1]) {
        track.center.project(b.ax + (b.bx - b.ax) * t, b.az + (b.bz - b.az) * t, at);
        expect(Math.abs(at.offset)).toBeGreaterThan(track.center.at(at.s, linePoint()).half - 0.05);
      }
  });

  it('spaces jumps and rollers apart, away from the pit ends and the grid straight', () => {
    const spans = featureSpans(def).sort((a, b) => a.from - b.from);
    spans.forEach((span, i) => {
      const next = spans[(i + 1) % spans.length];
      if (next && spans.length > 1) expect(wrap(next.from - span.from, length)).toBeGreaterThan(span.length + 0.5);
      for (const end of [track.pit.entry, track.pit.exit]) {
        expect(wrap(end - span.from, length)).toBeGreaterThan(span.length + 1);
        expect(wrap(span.from - end, length)).toBeGreaterThan(1);
      }
    });
    const grid = straights(track)[0];
    for (const jump of track.jumps) if (grid) expect(wrap(jump.takeoff - grid.from, length)).toBeGreaterThan(grid.length);
  });

  it('posts marshals round the lap beside the track, never in the pit lane', () => {
    expect(track.marshals.length).toBeGreaterThanOrEqual(5);
    for (const m of track.marshals) {
      const at = track.center.project(m.x, m.z, projection());
      expect(at.distance).toBeGreaterThan(track.center.at(at.s, linePoint()).half + 0.3);
      for (const box of track.pit.boxes) expect(Math.hypot(m.x - box.x, m.z - box.z)).toBeGreaterThan(0.6);
    }
  });
});

describe.each(TRACKS.map((def, i) => [def.id, buildTrack(def), buildTrack(MIRRORED[i] as (typeof MIRRORED)[number])] as const))('%s in the mirror', (id, track, twin) => {
  it('is the same lap with left and right changed over', () => {
    expect(trackById(twin.def.id)).toBe(twin.def);
    expect(baseOf(twin.def.id)).toBe(id);
    expect(twin.center.length).toBeCloseTo(track.center.length, 1);
    expect(twin.jumps).toHaveLength(track.jumps.length);
    for (let s = 0; s < track.center.length; s += 2) {
      const a = track.center.at(s, linePoint());
      const b = twin.center.at(s, linePoint());
      expect(b.x).toBeCloseTo(-a.x, 1);
      expect(b.z).toBeCloseTo(a.z, 1);
      expect(b.half).toBeCloseTo(a.half, 2);
    }
    expect(twin.pit.side).toBe(-track.pit.side);
  });

  it('keeps tents and the podium out of the infield', () => {
    for (const f of twin.furniture.filter((x) => x.kind === 'tent' || x.kind === 'podium')) expect(isInfield(twin.def, twin.center.project(f.x, f.z, projection()).offset)).toBe(false);
  });
});
