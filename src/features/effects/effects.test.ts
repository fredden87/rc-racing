import { describe, expect, it } from 'vitest';
import { createRng } from '@/shared';
import { dirtAfter, due, DUST, GRAIN, markStrength, smokeRate, tyreSmoke, splashing, SPRAY, throwing, throwOf, wearOf } from './emission';
import { createMarks } from './marks';
import { createEmission, createParticles } from './particles';
import { createRumble } from './rumble';
import { SURFACES } from '@/features/surfaces';

describe('wet ground', () => {
  it('gives water instead of dust, and none indoors or where it freezes', () => {
    const never = ['carpet', 'snow', 'ice', 'powder'];
    for (const surface of SURFACES) {
      const [dry, wet] = [throwOf(surface, false), throwOf(surface, true)];
      expect(dry.colour).toBe(surface.dust);
      if (never.includes(surface.id)) expect(wet.dust + wet.grain).toBe(0);
      else expect(wet.colour[2] - wet.colour[0]).toBeGreaterThan(dry.colour[2] - dry.colour[0]);
    }
  });

  it('is thrown up by rolling tyres too, but not by a car that stands or flies', () => {
    expect(splashing(8, 0, 6)).toBeGreaterThan(throwing(8, 0, 6) * 1.5);
    expect(splashing(0.5, 0, 6)).toBe(0);
    expect(splashing(8, 3, 0)).toBe(0);
  });
});

describe('scrapes', () => {
  it('come from hard knocks only, and most of all from the ground', () => {
    expect(wearOf('ground', 0.8)).toBe(0);
    expect(wearOf('landing', 4)).toBe(0);
    expect(wearOf('ground', 3)).toBeGreaterThan(wearOf('wall', 3));
    expect(wearOf('wall', 3)).toBeGreaterThan(wearOf('car', 3));
  });
});

describe('particles', () => {
  it('live, move and die, and stand still when time does', () => {
    const pool = createParticles(8);
    const rng = createRng(1);
    const from = { ...createEmission(), y: 0.1, vx: 1 };
    pool.spawn(DUST, from, rng);
    pool.update(0.1);
    const x = pool.center[0] ?? 0;
    expect(pool.count).toBe(1);
    expect(x).toBeGreaterThan(0.05);
    expect(pool.data[1]).toBeGreaterThan(0);
    pool.update(0);
    expect(pool.center[0]).toBe(x);
    for (let i = 0; i < 40; i++) pool.update(0.1);
    expect(pool.count).toBe(0);
  });

  it('never holds more than its limit and keeps grit above the ground', () => {
    const pool = createParticles(16);
    pool.limit = 4;
    const rng = createRng(2);
    for (let i = 0; i < 10; i++) pool.spawn(GRAIN, { ...createEmission(), y: 0.01 }, rng);
    expect(pool.count).toBe(4);
    for (let i = 0; i < 20; i++) pool.update(1 / 60);
    for (let i = 0; i < pool.count; i++) expect(pool.center[i * 3 + 1]).toBeGreaterThanOrEqual(0);
  });
});

describe('what a wheel throws', () => {
  it('throws more when sliding, and nothing in the air', () => {
    expect(throwing(8, 0, 0)).toBe(0);
    expect(throwing(0, 0, 4)).toBe(0);
    expect(throwing(6, 3, 4)).toBeGreaterThan(throwing(6, 0, 4));
  });

  it('dirties bodies fastest on dirt and sand, not at all on carpet', () => {
    expect(dirtAfter(0, SPRAY.dirt, 100)).toBeGreaterThan(dirtAfter(0, SPRAY.clay, 100));
    expect(dirtAfter(0, SPRAY.sand, 100)).toBeGreaterThan(dirtAfter(0, SPRAY.clay, 100));
    expect(dirtAfter(0.5, SPRAY.carpet, 1000)).toBe(0.5);
    expect(dirtAfter(0, SPRAY.clay, 50)).toBeGreaterThan(1.5 * (dirtAfter(0.6, SPRAY.clay, 50) - 0.6));
    expect(dirtAfter(0.9, SPRAY.sand, 1000)).toBe(1);
  });

  it('marks hard floors only when sliding and loose ground always', () => {
    expect(markStrength(SPRAY.asphalt, 8, 0.5, 0.2)).toBe(0);
    expect(markStrength(SPRAY.asphalt, 8, 2.5, 3)).toBeGreaterThan(0.5);
    expect(markStrength(SPRAY.dirt, 4, 0.2, 0)).toBeGreaterThan(0.2);
  });

  it('shows where a tyre has rolled on every loose ground', () => {
    for (const id of ['dirt', 'sand', 'gravel', 'snow', 'powder'] as const) {
      const darker = markStrength(SPRAY[id], 5, 0.2, 0) * (1 - SPRAY[id].tint[1]);
      expect(darker, id).toBeGreaterThan(0.12);
      expect(darker, id).toBeLessThan(0.3);
    }
  });

  it('smokes off the tyres of a car that slides over hard ground, and off nothing else', () => {
    expect(tyreSmoke(SPRAY.asphalt, 4, 3)).toBeGreaterThan(0.6);
    expect(tyreSmoke(SPRAY.asphalt, 1.5, 3)).toBeLessThan(tyreSmoke(SPRAY.asphalt, 2.5, 3));
    expect(tyreSmoke(SPRAY.asphalt, 0.8, 3)).toBe(0);
    expect(tyreSmoke(SPRAY.asphalt, 4, 0)).toBe(0);
    expect(tyreSmoke(SPRAY.clay, 4, 3)).toBe(0);
  });

  it('smokes more at idle and on the starter than flat out', () => {
    expect(smokeRate(true, false, 7000, 35000, 0)).toBeGreaterThan(smokeRate(true, false, 32000, 35000, 1));
    expect(smokeRate(true, true, 7000, 35000, 0)).toBeGreaterThan(smokeRate(true, false, 7000, 35000, 0));
    expect(smokeRate(false, false, 0, 35000, 0)).toBe(0);
  });

  it('spreads a rate over frames without losing any', () => {
    const carry = new Float32Array(1);
    let total = 0;
    for (let i = 0; i < 60; i++) total += due(carry, 0, 10 / 60);
    expect(total).toBeGreaterThanOrEqual(9);
    expect(total).toBeLessThanOrEqual(10);
  });
});

describe('tyre marks', () => {
  it('lays a continuous ribbon and breaks it after a jump', () => {
    const marks = createMarks(4, 1, () => 0);
    const tint = [0.5, 0.5, 0.5] as const;
    marks.add(0, 0, 0, 0.02, tint, 0.5);
    marks.add(0, 0, 0.01, 0.02, tint, 0.5);
    expect(marks.written).toBe(0);
    marks.add(0, 0, 0.1, 0.02, tint, 0.5);
    marks.add(0, 0, 0.2, 0.02, tint, 0.5);
    expect(marks.written).toBe(2);
    // The second quad begins where the first ended.
    expect([...marks.position.slice(12, 18)]).toEqual([...marks.position.slice(6, 12)]);
    // Driving towards +z, the left edge is at +x.
    expect(marks.position[0]).toBeCloseTo(0.02);
    expect(marks.position[3]).toBeCloseTo(-0.02);
    marks.add(0, 0, 3, 0.02, tint, 0.5);
    marks.lift(0);
    marks.add(0, 0, 3.1, 0.02, tint, 0.5);
    expect(marks.written).toBe(2);
    for (let i = 1; i <= 8; i++) marks.add(0, 0, 3.1 + i * 0.1, 0.02, tint, 0.5);
    expect(marks.written).toBeGreaterThan(marks.capacity);
  });
});

describe('rumble', () => {
  const smooth = { speed: 10, bumps: 0, slide: 0 };
  const after = (kind: 'landing' | 'wall', speed: number): number => {
    const r = createRumble();
    r.knock(kind, speed);
    r.step(1 / 60, smooth);
    return r.strong;
  };

  it('hits harder for a harder knock and is silent for the suspension at work', () => {
    expect(after('landing', 0.5)).toBe(0);
    expect(after('landing', 1.5)).toBeGreaterThan(0.2);
    expect(after('landing', 3)).toBeGreaterThan(after('landing', 1.5));
    expect(after('wall', 20)).toBe(1);
  });

  it('fades within a third of a second and then stops for good', () => {
    const r = createRumble();
    r.knock('wall', 9);
    for (let i = 0; i < 30; i++) r.step(1 / 60, smooth);
    expect([r.strong, r.weak]).toEqual([0, 0]);
  });

  it('lets rough ground and sliding tyres be felt, only faintly and never standing still', () => {
    const r = createRumble();
    r.step(1 / 60, { speed: 8, bumps: 0.007, slide: 3 });
    expect(r.weak).toBeGreaterThan(0.1);
    expect(r.weak).toBeLessThan(0.4);
    r.step(1 / 60, { speed: 0, bumps: 0.007, slide: 0 });
    expect(r.weak).toBe(0);
  });
});
