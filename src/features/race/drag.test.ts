import { describe, expect, it } from 'vitest';
import { createEventBus, FIXED_DT } from '@/shared';
import type { Difficulty } from '@/features/ai-drivers';
import { carById, CARS, defaultSetup } from '@/features/cars';
import type { PowerType } from '@/features/powertrain';
import { bestTire, createDragSession, idealPass } from '@/features/race';
import type { EntryConfig, PlayerControl, Session, SessionConfig } from '@/features/race';
import { buildTrack, DRAG_STRIP, TRACKS } from '@/features/tracks';

const REPORT = process.env['DRIVE_REPORT'] === '1';
const track = buildTrack(DRAG_STRIP);
const POWERS: readonly PowerType[] = ['electric', 'nitro'];
const setupOf = (carId: string) => ({ ...defaultSetup(carById(carId)), tire: bestTire(DRAG_STRIP) });
const entry = (carId: string, power: PowerType, driver: EntryConfig['driver'] = 'ai', skill = 0.5): EntryConfig => ({
  name: driver, driver, carId, power, setup: setupOf(carId), skill, look: { livery: carById(carId).liveries[0]?.id ?? '', custom: null, number: 1 },
});
const pass = (entries: readonly EntryConfig[], seed = 1, difficulty: Difficulty = 'medium', control: PlayerControl | null = null, watch?: (s: Session) => void): Session => {
  const config: SessionConfig = { mode: 'drag', trackId: DRAG_STRIP.id, time: 'dusk', limit: { kind: 'laps', laps: 1 }, start: 'grid', difficulty, seed, assists: { steering: 0.5, stability: 0.5 }, entries };
  const s = createDragSession(config, createEventBus(), control, track);
  for (let t = 0; t < 30 && s.phase !== 'finished'; t += FIXED_DT) {
    s.step(FIXED_DT);
    watch?.(s);
  }
  return s;
};
/** Full trigger so many seconds after the green light. */
const goAt = (delay: number, steer = 0): PlayerControl => {
  let session: Session | null = null;
  const control: PlayerControl = (car) => {
    const me = session?.player;
    const lane = me && session?.drag?.lanes[me.index];
    car.input.throttle = lane && session && session.drag && session.drag.clock - lane.green >= delay ? 1 : 0;
    car.input.steer = car.input.throttle * steer;
  };
  return Object.assign(control, { watch: (s: Session) => (session = s) });
};
const drive = (delay: number, steer = 0, seed = 1, rival = entry('skitter', 'electric')): Session => {
  const control = goAt(delay, steer) as PlayerControl & { watch: (s: Session) => void };
  return pass([entry('skitter', 'electric', 'player'), rival], seed, 'medium', control, control.watch);
};

describe('the drag strip', () => {
  it('is no race track, runs straight and leaves room to stop', () => {
    expect(TRACKS).not.toContain(DRAG_STRIP);
    expect(track.grid).toHaveLength(2);
    const p = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
    for (let d = -0.5; d < 40.23 + 18; d++) expect(Math.abs(track.center.at(track.startS + d, p).curvature), `${d}`).toBeLessThan(0.02);
  });

  it.each(CARS.map((c) => c.id))('takes %s from line to line in a few seconds with either motor', (id) => {
    for (const power of POWERS) {
      const ideal = idealPass(track, id, power, setupOf(id));
      if (REPORT) console.log('strip', id.padEnd(11), power.padEnd(9), ideal.elapsed.toFixed(3), `${(ideal.speed * 3.6).toFixed(0)} km/h`, `roll-out ${ideal.rollOut.toFixed(3)}`);
      expect(ideal.elapsed).toBeGreaterThan(2);
      expect(ideal.elapsed).toBeLessThan(6);
    }
  });

  it('brings two cars that are driven alike to the line together, whatever they are', () => {
    for (const [a, b] of [['needle', 'thunderbox'], ['haulaway', 'whippet'], ['skitter', 'brackish']] as const) {
      const { drag } = pass([entry(a, 'nitro'), entry(b, 'electric')]);
      const [x, y] = drag?.lanes ?? [];
      const slack = (l: typeof x): number => (l?.elapsed ?? 99) - (l?.ideal ?? 0);
      expect((x?.green ?? 0) + (x?.ideal ?? 0)).toBeCloseTo((y?.green ?? 0) + (y?.ideal ?? 0), 6);
      expect(Math.min(x?.green ?? 1, y?.green ?? 1)).toBe(0);
      for (const l of [x, y]) expect(slack(l), `${a} ${b}`).toBeLessThan(0.4);
      for (const l of [x, y]) expect(slack(l), `${a} ${b}`).toBeGreaterThan(-0.02);
    }
  });

  it('gives the pass to whoever is home first', () => {
    for (let seed = 1; seed < 9; seed++) {
      const s = pass([entry('skitter', 'electric'), entry('needle', 'nitro')], seed);
      const [first, second] = s.results();
      expect(s.phase).toBe('finished');
      if (s.drag?.lanes.every((l) => l.foul === null)) expect(first?.time ?? 0).toBeLessThan(second?.time ?? 0);
    }
  });

  it('turns the light red for whoever leaves early, and gives the pass away', () => {
    const early = drive(-0.45);
    expect(early.drag?.lanes[0].foul).toBe('red');
    expect(early.drag?.lanes[0].reaction ?? 1).toBeLessThan(0);
    expect(early.results()[0]?.isPlayer).toBe(false);
    const good = drive(-0.05);
    expect(good.drag?.lanes[0].foul).toBeNull();
    expect(good.drag?.lanes[0].reaction ?? 1).toBeLessThan(0.12);
    expect(good.results()[0]?.isPlayer).toBe(true);
    // Waiting for the green itself is safe and late.
    expect(drive(0.25).results()[0]?.isPlayer).toBe(false);
  });

  it('gives the pass away for driving into the other lane', () => {
    const s = drive(-0.1, 0.5);
    expect(s.drag?.lanes[0].foul).toBe('lane');
    expect(s.results()[0]?.isPlayer).toBe(false);
  });

  it('stops every car on the straight behind the line', () => {
    for (const { id } of CARS) {
      const s = pass([entry(id, 'nitro'), entry(id, 'electric')]);
      for (let t = 0; t < 4; t += FIXED_DT) s.step(FIXED_DT);
      const at = { s: 0, offset: 0, distance: 0 };
      for (const c of s.competitors) {
        const beyond = track.center.project(c.car.position.x, c.car.position.z, at).s - track.startS - 40.23;
        if (REPORT) console.log('stops', id.padEnd(11), c.entry.power.padEnd(9), beyond.toFixed(1), 'm behind the line, lane', at.offset.toFixed(2));
        expect(beyond, id).toBeGreaterThan(0);
        expect(beyond, id).toBeLessThan(24);
        expect(c.car.speed, id).toBeLessThan(1);
        expect(Math.abs(at.offset - (c.index === 0 ? 0.625 : -0.625)), id).toBeLessThan(0.3);
      }
    }
  });

  it('ends without a car that never leaves', () => {
    const s = drive(99);
    expect(s.phase).toBe('finished');
    expect(s.time).toBeLessThan(16);
    expect(s.results()[0]?.isPlayer).toBe(false);
  });

  it('meets quicker thumbs in better company', () => {
    const mean = (d: Difficulty): number => {
      let sum = 0;
      for (let seed = 1; seed <= 10; seed++) sum += pass([entry('skitter', 'electric'), entry('skitter', 'electric')], seed, d).drag?.lanes.reduce((n, l) => n + (l.reaction ?? 1) + (l.elapsed ?? 9) - l.ideal, 0) ?? 9;
      return sum / 20;
    };
    const [easy, medium, hard] = [mean('easy'), mean('medium'), mean('hard')];
    if (REPORT) console.log('packages', easy, medium, hard);
    expect(easy).toBeGreaterThan(medium + 0.04);
    expect(medium).toBeGreaterThan(hard + 0.04);
    expect(hard).toBeGreaterThan(0.03);
  });
});
