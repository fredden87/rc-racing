import { describe, expect, it } from 'vitest';
import { buildTrack, TRACKS } from '@/features/tracks';
import { trackPlan } from './index';
import { byBestLap, createEnergyBook, createGapBook, formatClock, needsStop, fillState, createPlaceCaller, tyreState } from './timing';

describe('hud timing', () => {
  it('puts the quickest lap of a practice first, and who has none last', () => {
    const cars = [{ index: 0, bestLap: null }, { index: 1, bestLap: 21.4 }, { index: 2, bestLap: null }, { index: 3, bestLap: 20.9 }];
    expect(cars.sort(byBestLap).map((c) => c.index)).toEqual([3, 1, 0, 2]);
  });

  it('measures gaps at the same gate and counts laps down', () => {
    const book = createGapBook(4);
    for (let i = 0; i < 9; i++) book.pass(0, i * 5);
    for (let i = 0; i < 3; i++) book.pass(1, i * 5 + 1.5);
    expect(book.gap(1, 0, 11.5)).toEqual({ laps: 1, seconds: 1.5 });
    expect(book.gap(0, 0, 40)).toEqual({ laps: 0, seconds: 0 });
    expect(book.gap(2, 0, 40)).toBeNull();
  });

  it('never shows a car closer than one that runs ahead of it', () => {
    const book = createGapBook(6);
    const starts = [0, 0.3, 0.5, 0.7];
    // Everybody loses a little more time per gate than the car in front.
    const passes = starts.flatMap((late, i) => Array.from({ length: 5 }, (_, gate) => ({ i, at: late + gate * (4 + i * 0.6) })));
    passes.sort((a, b) => a.at - b.at);
    let next = 0;
    for (let now = 2; now < 22; now += 0.1) {
      for (let p = passes[next]; p && p.at <= now; p = passes[++next]) book.pass(p.i, p.at);
      const shown = starts.map((_, i) => book.gap(i, 0, now)?.seconds ?? -1);
      expect(shown, `at ${now.toFixed(1)} s`).toEqual([...shown].sort((a, b) => a - b));
    }
  });

  it('tells what a lap does to the gap between two cars', () => {
    const book = createGapBook(4);
    // The rear car makes up a tenth at each gate.
    for (let i = 0; i < 10; i++) book.pass(0, i * 5);
    for (let i = 0; i < 4; i++) book.pass(1, 2 + i * 4.9);
    expect(book.chase(1, 0, 16.8)).toMatchObject({ laps: 1, trend: null });
    for (let i = 4; i < 8; i++) book.pass(1, 2 + i * 4.9);
    const chase = book.chase(1, 0, 36.4);
    expect(chase?.seconds).toBeCloseTo(1.3);
    expect(chase?.trend).toBeCloseTo(-0.4);
    expect(book.chase(0, 1, 45)).toBeNull();
    // Overtaken since a lap ago: the change counts from the wrong side of nothing.
    const swap = createGapBook(1);
    [0, 11].forEach((t) => swap.pass(0, t));
    [1, 10].forEach((t) => swap.pass(1, t));
    expect(swap.chase(0, 1, 11)?.trend).toBeCloseTo(2);
  });

  it('estimates laps left from the laps already driven', () => {
    const book = createEnergyBook();
    book.lineCrossed(1);
    expect(book.lapsLeft(1)).toBeNull();
    book.lineCrossed(0.9);
    book.lineCrossed(0.8);
    expect(book.lapsLeft(0.8)).toBeCloseTo(8);
    book.serviced();
    book.lineCrossed(1);
    expect(book.lapsLeft(1)).toBeCloseTo(10);
  });

  it('calls the car in only when it would not make the finish', () => {
    expect(needsStop(0.5, 5, 20)).toBe(false);
    expect(needsStop(0.15, 1.5, 6)).toBe(true);
    expect(needsStop(0.15, 1.5, 1)).toBe(false);
    expect(needsStop(0.1, null, null)).toBe(true);
  });

  it('tells how far the fuel goes while the tank is filled', () => {
    expect(fillState(3.7, 8.2)).toEqual({ text: 'Fuel for 3 of 9 laps', enough: false });
    expect(fillState(9, 8.2).enough).toBe(true);
    expect(fillState(9.4, null).text).toBe('Fuel for 9 laps. Throttle to go');
    expect(tyreState('Refuelling. Throttle to go', 'Slick', 0.5)).toBe('Refuelling, then slick tyres');
    expect(tyreState('Enough to the flag', 'Slick', 1)).toBe('Slick tyres going on');
  });

  it('formats a race clock', () => {
    expect(formatClock(125.9)).toBe('2:05');
    expect(formatClock(-1)).toBe('0:00');
  });

  it('draws every track as the drivers see it, stand towards the bottom', () => {
    for (const def of TRACKS) {
      const plan = trackPlan(buildTrack(def));
      expect(plan.line.startsWith('M')).toBe(true);
      expect(plan.line.includes('NaN') || plan.pit.includes('NaN')).toBe(false);
      const ys = plan.line.slice(1, -1).split('L').map((point) => Number(point.split(' ')[1]));
      expect(plan.stand.y).toBeGreaterThanOrEqual(ys.reduce((a, b) => a + b, 0) / ys.length - 0.1);
      // The word for the pits stands clear of the lane and of the road.
      const lane = plan.pit.slice(1).split('L').map((point) => point.split(' ').map(Number));
      const gap = Math.min(...lane.map(([u = 0, v = 0]) => Math.hypot(u - plan.pitSign.x, v - plan.pitSign.y)));
      expect(gap, def.id).toBeGreaterThan(1);
      // The map of the race shows the whole lap, but not the empty ground in front of the stand.
      const { lapBox: lap, viewBox: whole } = plan;
      expect(lap.y).toBeLessThan(Math.min(...ys));
      expect(lap.y + lap.height).toBeGreaterThan(Math.max(...ys));
      expect(whole.y + whole.height).toBeGreaterThanOrEqual(plan.stand.y);
      expect(lap.height).toBeLessThan(whole.height);
    }
  });

  it('draws the lap from the start line on, and every jump', () => {
    for (const def of TRACKS) {
      const track = buildTrack(def);
      const plan = trackPlan(track);
      const p = track.center.at(track.startS, { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 });
      const [u = NaN, v = NaN] = plan.line.slice(1).split('L')[0]?.split(' ').map(Number) ?? [];
      expect(Math.hypot(u - p.x * plan.flip, v - p.z * plan.flip), def.id).toBeLessThan(0.05);
      expect(plan.jumps.split('M').length - 1, def.id).toBe(track.jumps.length);
      expect(plan.jumps.includes('NaN')).toBe(false);
    }
  });
});

describe('the call of a place', () => {
  it('waits for a place to settle and takes it back when it is lost', () => {
    const caller = createPlaceCaller(2);
    const run = (place: number, seconds: number): (string | null)[] =>
      Array.from({ length: Math.round(seconds / 0.05) }, () => caller.step(place, 0.05)).flatMap((c) => (c ? [`${c.up ? 'up' : 'down'} ${c.place}`] : []));
    // From second to fourth with a moment in third: third is never called.
    expect(run(3, 0.4)).toEqual([]);
    expect(run(4, 0.5)).toEqual([]);
    expect(run(4, 1)).toEqual(['down 4']);
    expect(caller.stale).toBe(false);
    // Lost again right after the call: the call has to go.
    expect(run(3, 0.05)).toEqual([]);
    expect(caller.stale).toBe(true);
    expect(run(4, 1)).toEqual([]);
    expect(caller.stale).toBe(false);
    expect(run(1, 1)).toEqual(['up 1']);
    caller.know(5);
    expect(run(5, 1)).toEqual([]);
  });
});
