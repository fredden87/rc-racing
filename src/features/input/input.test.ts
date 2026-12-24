import { describe, expect, it } from 'vitest';
import { createStepper, FIXED_DT } from '@/shared';
import { CONTROLS, DEFAULT_BINDINGS, parseBindings, rebind } from './bindings';
import { createRamp } from './ramp';

describe('key bindings', () => {
  const allKeys = (b: typeof DEFAULT_BINDINGS): string[] => CONTROLS.flatMap((c) => [...b[c]]);

  it('hands the replaced key to a control that lost its only one', () => {
    const b = rebind(DEFAULT_BINDINGS, 'reset', 'KeyC');
    expect(b.reset).toEqual(['KeyC']);
    expect(b.camera).toEqual(['KeyR']);
  });

  it('never leaves a control without a key or a key on two controls, also after a reload', () => {
    let b = DEFAULT_BINDINGS;
    for (const [i, c] of [...CONTROLS, ...CONTROLS].entries()) {
      b = rebind(b, c, allKeys(b)[(i * 5) % allKeys(b).length] ?? 'KeyX');
      expect(CONTROLS.every((x) => b[x].length > 0)).toBe(true);
      expect(new Set(allKeys(b)).size).toBe(allKeys(b).length);
      expect(parseBindings(JSON.parse(JSON.stringify(b)))).toEqual(b);
    }
  });

  it('repairs a save in which a control had lost its key', () => {
    const b = parseBindings({ ...DEFAULT_BINDINGS, reset: ['KeyC'], camera: [] });
    expect(b.reset).toEqual(['KeyC']);
    expect(b.camera).toHaveLength(1);
    expect(b.camera).not.toEqual(['KeyC']);
    expect(new Set(allKeys(b)).size).toBe(allKeys(b).length);
  });
});

describe('key ramp', () => {
  it('gives the car the same inputs at 60 and at 240 frames a second', () => {
    const play = (fps: number): number[] => {
      const ramp = createRamp();
      const seen: number[] = [];
      const advance = createStepper((dt) => {
        ramp.step(dt, { steer: 1, throttle: 1, brake: 0, analog: false }, 1);
        seen.push(ramp.steer, ramp.throttle);
      });
      for (let i = 0; i < fps / 4; i++) advance(1 / fps);
      return seen.slice(0, 80);
    };
    expect(play(60)).toEqual(play(240));
  });

  it('answers within a tenth of a second and follows a stick at once', () => {
    const ramp = createRamp();
    for (let i = 0; i < 0.1 / FIXED_DT; i++) ramp.step(FIXED_DT, { steer: 1, throttle: 1, brake: 0, analog: false }, 1);
    expect(ramp.steer).toBeGreaterThan(0.6);
    expect(ramp.throttle).toBeGreaterThan(0.75);
    ramp.step(FIXED_DT, { steer: -0.3, throttle: 0.2, brake: 2, analog: true }, 1);
    expect([ramp.steer, ramp.throttle, ramp.brake]).toEqual([-0.3, 0.2, 1]);
  });
});
