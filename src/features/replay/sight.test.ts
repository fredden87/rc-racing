import { describe, expect, it } from 'vitest';
import { buildTrack, trackById } from '@/features/tracks';
import { createBarrierField } from '@/shared';
import { inSight } from './sight';

const ground = buildTrack(trackById('foxhole')).ground;
const at = (x: number, y: number, z: number) => ({ x, y, z });
const flat = { ...ground, heightAt: () => 0 };
const hill = { ...ground, heightAt: (x: number) => (Math.abs(x) < 0.5 ? 0.6 : 0) };
const none = createBarrierField([]);
const edge = createBarrierField([{ ax: 0, az: -1, bx: 0, bz: 1, top: 0.12 }]);

describe('the sight of a trackside camera', () => {
  it('is open over flat ground', () => expect(inSight({ ground: flat, barriers: none, marshals: [] }, at(-3, 0.15, 0), at(3, 0.05, 0))).toBe(true));
  it('ends at a hill, unless the camera is high enough', () => {
    expect(inSight({ ground: hill, barriers: none, marshals: [] }, at(-3, 0.15, 0), at(3, 0.05, 0))).toBe(false);
    expect(inSight({ ground: hill, barriers: none, marshals: [] }, at(-3, 2, 0), at(3, 0.05, 0))).toBe(true);
  });
  it('ends at the edging, but passes over and beside it', () => {
    expect(inSight({ ground: flat, barriers: edge, marshals: [] }, at(-3, 0.15, 0), at(3, 0.05, 0))).toBe(false);
    expect(inSight({ ground: flat, barriers: edge, marshals: [] }, at(-0.4, 0.4, 0), at(3, 0.05, 0))).toBe(true);
    expect(inSight({ ground: flat, barriers: edge, marshals: [] }, at(-3, 0.15, 2), at(3, 0.05, 2))).toBe(true);
  });
  it('ends at a marshal, but not at one behind the camera', () => {
    const marshals = [{ x: 0, z: 0.1, s: 0 }];
    expect(inSight({ ground: flat, barriers: none, marshals }, at(-3, 0.8, 0), at(3, 0.05, 0))).toBe(false);
    expect(inSight({ ground: flat, barriers: none, marshals }, at(0.35, 0.8, 0), at(3, 0.05, 0))).toBe(true);
  });
});
