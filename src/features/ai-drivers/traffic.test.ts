import { describe, expect, it } from 'vitest';
import type { VehicleBody } from '@/features/vehicle-dynamics';
import type { Road } from './traffic';
import { createTraffic } from './traffic';
import { STYLES, styleOf } from './tuning';
import type { AiSituation, Habit, Rival } from './types';

// A straight along +z. To the left is +x, and so is a positive offset.
const road: Road = { half: 1.6, tx: 0, tz: 1, turn: 0, turnIn: Infinity, qualifying: false };
const TOP = 9;

/** The most this driver allows itself with one other car about, which is `ahead` metres further on. */
const capBehind = (other: { ahead: number; aside: number; speed: number; drift?: number }, speed: number): number => {
  const body = (x: number, z: number, vx: number, vz: number): VehicleBody => ({ position: { x, y: 0, z }, velocity: { x: vx, y: 0, z: vz } }) as VehicleBody;
  const me = body(0, 20, 0, speed);
  const them = body(other.aside, 20 + other.ahead, other.drift ?? 0, other.speed);
  const rivals = [{ car: them, s: 20 + other.ahead, offset: other.aside }] as unknown as Rival[];
  const now = { s: 20, offset: 0 } as AiSituation;
  const plan = { offset: 0, cap: TOP, push: 1 };
  const traffic = createTraffic(me, rivals, 100, STYLES.medium);
  traffic.follow(now, 0);
  traffic.apply(now, speed, road, plan);
  return plan.cap;
};

describe('a driver with somebody in front', () => {
  it('leaves a car alone that keeps to its own side', () => {
    expect(capBehind({ ahead: 1, aside: 1, speed: 4 }, 5)).toBe(TOP);
  });

  it('lifts for one that comes across its nose', () => {
    expect(capBehind({ ahead: 1, aside: 1, speed: 4, drift: -2 }, 5)).toBeLessThan(6);
    expect(capBehind({ ahead: 1, aside: 1, speed: 4, drift: 2 }, 5)).toBe(TOP);
  });

  it('gives way side by side to whoever has the nose in front', () => {
    expect(capBehind({ ahead: 0.4, aside: 0.7, speed: 4, drift: -2 }, 4.5)).toBeLessThan(4);
    expect(capBehind({ ahead: -0.4, aside: 0.7, speed: 4, drift: -2 }, 4.5)).toBe(TOP);
  });

  it('comes up behind a slow car no faster than it can brake', () => {
    const far = capBehind({ ahead: 2.4, aside: 0.1, speed: 2 }, 7);
    const near = capBehind({ ahead: 0.8, aside: 0.1, speed: 2 }, 7);
    expect(far).toBeLessThan(6);
    expect(near).toBeLessThan(3.5);
    expect(near).toBeGreaterThan(2);
  });
});

describe('a driver with a quicker car behind', () => {
  /** How far to the side a driver goes for one that comes up from behind just before a left-hand bend. */
  const moves = (teams: readonly [number?, number?], style: 'easy' | 'hard', habit?: Habit): number => {
    const at = (z: number, vz: number): VehicleBody => ({ position: { x: 0, y: 0, z }, velocity: { x: 0, y: 0, z: vz } }) as VehicleBody;
    const [me, them] = [at(20, 5), at(19, 5.3)];
    const rivals = [{ car: me, s: 20, offset: 0, team: teams[0] }, { car: them, s: 19, offset: 0, team: teams[1] }] as unknown as Rival[];
    const now = { s: 20, offset: 0 } as AiSituation;
    const plan = { offset: 0, cap: TOP, push: 1 };
    const traffic = createTraffic(me, rivals, 100, styleOf(style, habit));
    traffic.follow(now, 0);
    traffic.apply(now, 5, { ...road, turn: 0.3, turnIn: 3 }, plan);
    return plan.offset;
  };

  it('holds the inside in a final, but moves over for a mate', () => {
    expect(moves([], 'hard')).toBeCloseTo(0.22);
    expect(moves([0, 1], 'hard')).toBeCloseTo(0.22);
    expect(Math.abs(moves([1, 1], 'hard'))).toBeCloseTo(0.6);
    expect(Math.abs(moves([1, 1], 'easy'))).toBeCloseTo(0.6);
    expect(moves([0, 1], 'easy')).toBe(0);
  });

  it('closes the door further when known for it, but never among newcomers, who leave room', () => {
    expect(moves([], 'hard', 'wall')).toBeGreaterThan(0.35);
    expect(moves([], 'easy', 'wall')).toBe(0);
  });
});
