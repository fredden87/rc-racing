import { describe, expect, it } from 'vitest';
import type { VehicleBody } from '@/features/vehicle-dynamics';
import type { Road } from './traffic';
import { createTraffic } from './traffic';
import { STYLES } from './tuning';
import type { AiSituation, Rival } from './types';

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
