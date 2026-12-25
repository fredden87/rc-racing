import { afterEach, describe, expect, it } from 'vitest';
import type { TrackDesign } from '@/features/tracks';
import { DESIGN_LIMITS, drawLayout, ownTracks, setOwnTracks, survey } from '@/features/tracks';
import { addObstacle, insertPoint, moveObstacle, movePoint, moveStart, removeObstacle, removePoint, SHEET } from './edit';
import { openLayout, packLayout } from './share';
import { createLayoutStore, MOST_LAYOUTS, NAME_LENGTH, parseDesign } from './store';

const drawn = drawLayout('own-1', 'Home', 'foxhole', 5);
/** Where the obstacles of a design are on the ground. */
const places = (d: TrackDesign): { x: number; z: number }[] => survey(d).sketch.obstacles.map((o) => o[0] ?? { x: 0, z: 0 });
const apart = (a: TrackDesign, b: TrackDesign): number => Math.max(...places(a).map((p, i) => Math.hypot(p.x - (places(b)[i]?.x ?? 99), p.z - (places(b)[i]?.z ?? 99))));

afterEach(() => setOwnTracks([]));

describe('changing a drawing', () => {
  it('leaves the obstacles where they are when a point is added to the line or taken away again', () => {
    expect(drawn.obstacles.length).toBeGreaterThan(1);
    const { sketch } = survey(drawn);
    for (let n = 0; n < drawn.points.length; n++) {
      const a = drawn.points[n] ?? { x: 0, z: 0 };
      const b = drawn.points[(n + 1) % drawn.points.length] ?? a;
      const at = sketch.nearest({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }).at;
      const on = sketch.line.reduce((best, p) => (Math.hypot(p.x - (a.x + b.x) / 2, p.z - (a.z + b.z) / 2) < Math.hypot(best.x - (a.x + b.x) / 2, best.z - (a.z + b.z) / 2) ? p : best));
      const more = insertPoint(drawn, at, on);
      if (!more) throw new Error('no room');
      expect(more.points).toHaveLength(drawn.points.length + 1);
      expect(apart(drawn, more), `point after ${n}`).toBeLessThan(0.8);
      const less = removePoint(more, Math.floor(at) + 1);
      expect(less?.points).toEqual(drawn.points);
      expect(less && apart(drawn, less), `taken away after ${n}`).toBeLessThan(0.8);
    }
  });

  it('keeps to the sheet and to the number of points and obstacles', () => {
    expect(movePoint(drawn, 2, { x: 900, z: -900 }).points[2]).toEqual({ x: SHEET.x[1], z: SHEET.z[0] });
    let d: TrackDesign | null = drawn;
    let count = 0;
    for (; d; d = insertPoint(d, 0.5, { x: 0, z: 0 })) count = d.points.length;
    expect(count).toBe(DESIGN_LIMITS.points[1]);
    for (d = drawn; d; d = removePoint(d, 0)) count = d.points.length;
    expect(count).toBe(DESIGN_LIMITS.points[0]);
    for (d = drawn; d; d = addObstacle(d, 'kicker')) count = d.obstacles.length;
    expect(count).toBe(DESIGN_LIMITS.obstacles);
  });

  it('puts a new obstacle where it can be raced', () => {
    const bare = { ...drawn, obstacles: [] };
    for (const kind of ['tabletop', 'double', 'kicker', 'rollers'] as const) {
      const next = addObstacle(bare, kind);
      expect(next && survey(next).faults, kind).toEqual([]);
    }
    const moved = moveObstacle(drawn, 0, drawn.points.length + 1);
    expect(moved.obstacles[0]?.at).toBe(1);
    expect(removeObstacle(drawn, 0).obstacles).toEqual(drawn.obstacles.slice(1));
  });
});

describe('the start line', () => {
  it('goes to the straight it is put on, and stays there when the line changes elsewhere', () => {
    // A rounded square: four straights as good as each other.
    const side = [-9, -4.5, 0, 4.5, 9];
    const r = 4;
    const points = [
      ...side.map((x) => ({ x, z: 0 })), { x: 11.8, z: 1.2 },
      ...side.map((x) => ({ x: 9 + r, z: x + 9 + r })), { x: 11.8, z: 24.8 },
      ...side.map((x) => ({ x: -x, z: 18 + 2 * r })), { x: -11.8, z: 24.8 },
      ...side.map((x) => ({ x: -9 - r, z: 9 + r - x })), { x: -11.8, z: 1.2 },
    ];
    const square: TrackDesign = { id: 'own-1', name: 'Square', ground: 'foxhole', points, obstacles: [] };
    const at = (d: TrackDesign): { x: number; z: number } => survey(d).sketch.start;
    for (const [start, x, z] of [[2, 0, 0], [8, 13, 13], [14, 0, 26], [20, -13, 13]] as const) {
      const put = moveStart(square, start);
      expect(survey(put).faults, `start at ${start}`).toEqual([]);
      expect(Math.hypot(at(put).x - x, at(put).z - z), `start at ${start}`).toBeLessThan(2.5);
      const more = insertPoint(put, 6.5, { x: 13, z: 6.2 });
      expect(more && Math.hypot(at(more).x - x, at(more).z - z), `a point more, start at ${start}`).toBeLessThan(2.7);
      const less = removePoint(put, 23);
      expect(less && Math.hypot(at(less).x - x, at(less).z - z), `a point less, start at ${start}`).toBeLessThan(2.7);
    }
    // In a bend there is no room for the grid: it goes to a straight beside it, and leaves room for the cars behind the line.
    expect(survey(moveStart(square, 5)).faults).toEqual([]);
    expect(survey(moveStart(square, 5)).def.stand).toBeDefined();
  });
});

describe('the layouts of the player', () => {
  it('lets those without faults be raced, and only those', () => {
    let saved = 0;
    const store = createLayoutStore(() => saved++);
    const first = store.draft('boxwood', 3);
    expect(store.designs).toEqual([]);
    store.put(first);
    expect(ownTracks().map((t) => t.name)).toEqual(['Layout 1']);
    store.put(movePoint(first, 6, first.points[0] ?? { x: 0, z: 0 }));
    expect(store.designs).toHaveLength(1);
    expect(ownTracks()).toEqual([]);
    store.put(first);
    const second = store.draft('foxhole', 4);
    expect(second).toMatchObject({ id: 'own-2', name: 'Layout 2' });
    store.put(second);
    expect(ownTracks()).toHaveLength(2);
    expect(saved).toBe(4);
    // A number is never used again.
    store.remove('own-2');
    expect(store.draft('foxhole', 4).id).toBe('own-3');
  });

  it('come back from the save file', () => {
    const store = createLayoutStore();
    store.put(store.draft('saltpan', 1));
    store.put(store.draft('quayside', 2));
    store.remove('own-2');
    const data: unknown = JSON.parse(JSON.stringify(store.dump()));
    const { designs } = store;
    store.reset();
    expect(ownTracks()).toEqual([]);
    store.load(data);
    expect(store.designs).toEqual(designs);
    expect(ownTracks()).toHaveLength(1);
    expect(store.draft('foxhole', 1).id).toBe('own-3');
  });

  it('refuse a save that makes no sense and keep what they have', () => {
    const store = createLayoutStore();
    store.put(store.draft('foxhole', 1));
    const good = store.designs[0] as TrackDesign;
    const bad: unknown[] = [
      null,
      { designs: {} },
      { next: 2, designs: [{ ...good, id: 'foxhole' }] },
      { next: 2, designs: [good, good] },
      { next: 2, designs: [{ ...good, ground: 'moon' }] },
      { next: 2, designs: [{ ...good, points: good.points.slice(0, 3) }] },
      { next: 2, designs: [{ ...good, points: good.points.map((p) => ({ ...p, x: NaN })) }] },
      { next: 2, designs: [{ ...good, start: -3 }] },
      { next: 2, designs: [{ ...good, obstacles: [{ kind: 'loop', at: 1 }] }] },
      { next: 2, designs: [{ ...good, obstacles: [{ kind: 'kicker', at: 400 }] }] },
    ];
    for (const data of bad) expect(() => store.load(data), JSON.stringify(data)?.slice(0, 60)).toThrow();
    expect(store.designs).toEqual([good]);
    expect(parseDesign({ ...good, name: '  A   very long name for a track ' }, 'own-9')).toMatchObject({ id: 'own-9', name: 'A very long name f' });
    expect(NAME_LENGTH).toBe(18);
  });

  it('travel as files', () => {
    const theirs = openLayout(packLayout(drawn), 'own-8');
    expect(theirs).toEqual({ ...drawn, id: 'own-8' });
    // By its shape a lap finds the layout it was driven on, whatever its number or name.
    expect(survey({ ...theirs, name: 'Other' }).def.shape).toBe(survey(drawn).def.shape);
    expect(survey(moveObstacle(theirs, 0, 1)).def.shape).not.toBe(survey(drawn).def.shape);
    expect(() => openLayout('hello', 'own-8')).toThrow('holds no layout');
    expect(() => openLayout('{"kind":"tenths-lap"}', 'own-8')).toThrow('holds a lap');
    expect(() => openLayout('{"kind":"tenths-layout","version":2}', 'own-8')).toThrow('newer version');
    expect(() => openLayout('{"kind":"tenths-layout","version":1,"layout":{"name":"x"}}', 'own-8')).toThrow('damaged');
  });

  it('are twelve at most', () => {
    const store = createLayoutStore();
    for (let i = 0; i < MOST_LAYOUTS + 2; i++) store.put({ ...drawn, id: `own-${i + 1}` });
    expect(store.designs).toHaveLength(MOST_LAYOUTS);
    expect(store.full).toBe(true);
  });
});
