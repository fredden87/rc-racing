import { describe, expect, it } from 'vitest';
import { carById, defaultSetup } from '@/features/cars';
import { createEventBus, FIXED_DT } from '@/shared';
import { bend, bentAll, repairSeconds, straighten } from './breakages';
import { createSession } from './session';
import type { EntryConfig, SessionConfig } from './types';
import { ArmBent, PitService } from './types';

const entry = (over: Partial<EntryConfig> = {}): EntryConfig => ({ name: 'You', driver: 'ai', carId: 'quadrel', power: 'electric', setup: defaultSetup(carById('quadrel')), look: { livery: 'signal', custom: null, number: 1 }, skill: 0.5, ...over });
const config = (over: Partial<SessionConfig> = {}): SessionConfig => ({ mode: 'quick', trackId: 'quayside', time: 'noon', limit: { kind: 'laps', laps: 4 }, start: 'grid', difficulty: 'hard', seed: 5, assists: { steering: 0.5, stability: 0.5 }, breakages: true, entries: [entry()], ...over });
const race = (over: Partial<SessionConfig> = {}) => {
  const bus = createEventBus();
  const session = createSession(config(over), bus, null);
  const me = session.competitors[0];
  if (!me) throw new Error('no car');
  const finish = (): void => {
    for (let i = 0; i < 240 * 600 && session.phase !== 'finished'; i++) session.step(FIXED_DT);
  };
  return { bus, session, me, car: me.car, finish };
};

describe('a hard knock', () => {
  /** On this side of a car that points along z, `x` to its left. */
  const at = (x: number, z: number) => {
    const { car } = race();
    car.place(0, 0, 0);
    const point = { x: car.position.x + x, y: car.position.y, z: car.position.z + z };
    return { car, point };
  };

  it('bends the arm nearest to it', () => {
    const corners = [[0.12, 0.2], [-0.12, 0.2], [0.12, -0.2], [-0.12, -0.2]] as const;
    corners.forEach(([x, z], wheel) => {
      const { car, point } = at(x, z);
      expect(bend(car, 'wall', 8, point)).toBe(wheel);
      expect(car.wheels.map((w) => w.bend > 0)).toEqual([0, 1, 2, 3].map((i) => i === wheel));
    });
  });

  it('has to be hard, and off the bumper', () => {
    const { car, point } = at(0.12, 0.2);
    expect(bend(car, 'wall', 4, point)).toBeNull();
    expect(bend(car, 'landing', 9, point)).toBeNull();
    expect(bend(car, 'ground', 9, point)).toBeNull();
    const nose = at(0, 0.2);
    bend(nose.car, 'wall', 8, nose.point);
    bend(car, 'wall', 8, point);
    expect(bentAll(nose.car)).toBeLessThan(bentAll(car) / 2);
    for (let i = 0; i < 9; i++) bend(car, 'car', 9, point);
    expect(bentAll(car)).toBe(1);
    expect(repairSeconds(car)).toBeGreaterThan(1);
    straighten(car);
    expect(bentAll(car) + repairSeconds(car)).toBe(0);
  });
});

describe('a bent arm', () => {
  it('costs time whichever corner it is', () => {
    const lap = (wheel: number | null): number => {
      const { me, car, finish } = race({ limit: { kind: 'laps', laps: 3 }, difficulty: 'medium' });
      const w = wheel === null ? undefined : car.wheels[wheel];
      if (w) w.bend = 1;
      finish();
      return ((me.lapTimes[1] ?? 0) + (me.lapTimes[2] ?? 0)) / 2;
    };
    const straight = lap(null);
    for (const wheel of [0, 1, 2, 3]) {
      expect(lap(wheel) / straight).toBeGreaterThan(1.01);
      expect(lap(wheel) / straight).toBeLessThan(1.08);
    }
  });

  it('is worth a stop while there is far to go, and none near the end', () => {
    const stops = (laps: number): { stops: number; bent: number; work: string[] } => {
      const { bus, me, car, finish } = race({ limit: { kind: 'laps', laps } });
      const work: string[] = [];
      bus.on(PitService, (e) => work.push(e.state));
      car.wheels[2].bend = car.wheels[1].bend = 0.9;
      finish();
      return { stops: me.pit.stops, bent: bentAll(car), work };
    };
    expect(stops(16)).toEqual({ stops: 1, bent: 0, work: ['start', 'done'] });
    expect(stops(4).stops).toBe(0);
  });

  it('comes from racing only where cars can break', () => {
    const knocks = (breakages: boolean): number => {
      let bent = 0;
      const { bus, finish } = race({ breakages, difficulty: 'easy', limit: { kind: 'laps', laps: 6 }, entries: [0, 1, 2, 3, 4].map((i) => entry({ name: `Driver ${i}`, skill: i / 5 })) });
      bus.on(ArmBent, () => bent++);
      finish();
      return bent;
    };
    expect(knocks(true)).toBeGreaterThan(0);
    expect(knocks(false)).toBe(0);
  });
});
