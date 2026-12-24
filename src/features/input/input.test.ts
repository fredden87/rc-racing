import { describe, expect, it } from 'vitest';
import { createStepper, FIXED_DT } from '@/shared';
import { CONTROLS, DEFAULT_BINDINGS, GUEST_KEYS, parseBindings, rebind, withoutGuest } from './bindings';
import type { Positions } from './mix';
import { createMixer } from './mix';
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

  it('leaves the first of two drivers a key for everything, and none of the second', () => {
    let b = DEFAULT_BINDINGS;
    for (const [c, k] of [['throttle', 'ArrowUp'], ['left', 'ArrowLeft'], ['right', 'ArrowRight'], ['reset', 'KeyW'], ['pause', 'KeyS']] as const) b = rebind(b, c, k);
    for (const bindings of [DEFAULT_BINDINGS, b]) {
      const own = withoutGuest(bindings);
      expect(CONTROLS.every((c) => own[c].length > 0)).toBe(true);
      expect(new Set(allKeys(own)).size).toBe(allKeys(own).length);
      for (const k of Object.values(GUEST_KEYS)) expect(allKeys(own)).not.toContain(k);
    }
    expect(withoutGuest(DEFAULT_BINDINGS).throttle).toEqual(['KeyW']);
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
        ramp.step(dt, { steer: 1, throttle: 1, brake: 0, directSteer: false, directPedals: false }, 1);
        seen.push(ramp.steer, ramp.throttle);
      });
      for (let i = 0; i < fps / 4; i++) advance(1 / fps);
      return seen.slice(0, 80);
    };
    expect(play(60)).toEqual(play(240));
  });

  it('answers within a tenth of a second and follows a stick at once', () => {
    const ramp = createRamp();
    for (let i = 0; i < 0.1 / FIXED_DT; i++) ramp.step(FIXED_DT, { steer: 1, throttle: 1, brake: 0, directSteer: false, directPedals: false }, 1);
    expect(ramp.steer).toBeGreaterThan(0.6);
    expect(ramp.throttle).toBeGreaterThan(0.75);
    ramp.step(FIXED_DT, { steer: -0.3, throttle: 0.2, brake: 2, directSteer: true, directPedals: true }, 1);
    expect([ramp.steer, ramp.throttle, ramp.brake]).toEqual([-0.3, 0.2, 1]);
  });
});

describe('several devices', () => {
  const none: Positions = { steer: 0, throttle: 0, brake: 0 };
  const hands = (over: Partial<Positions>): Positions => ({ ...none, ...over });

  it('ramps keys, d-pad and buttons but follows a stick, triggers and a thumb', () => {
    const mixer = createMixer();
    const seen = (keys: Positions, pad: { stick: Positions; digital: Positions } | null, touch: Positions | null): boolean[] => {
      mixer.read(keys, pad, touch, 0.08);
      return [mixer.target.directSteer, mixer.target.directPedals];
    };
    const drive = { steer: 1, throttle: 1 };
    expect(seen(hands(drive), null, null)).toEqual([false, false]);
    expect(seen(none, { stick: hands(drive), digital: none }, null)).toEqual([true, true]);
    expect(seen(none, { stick: none, digital: hands(drive) }, null)).toEqual([false, false]);
    expect(seen(none, null, hands(drive))).toEqual([true, false]);
  });

  it('lets keys ramp back to the middle while a gamepad lies idle', () => {
    const mixer = createMixer();
    const ramp = createRamp();
    const idle = { stick: hands({ steer: 0.03 }), digital: none };
    mixer.read(hands({ steer: 1 }), idle, null, 0.08);
    for (let i = 0; i < 60; i++) ramp.step(FIXED_DT, mixer.target, 1);
    mixer.read(none, idle, null, 0.08);
    ramp.step(FIXED_DT, mixer.target, 1);
    expect(ramp.steer).toBeGreaterThan(0.9);
  });

  it('is fine near the middle and still reaches full lock, on glass as on a stick', () => {
    const mixer = createMixer();
    const steer = (x: number): number => {
      mixer.read(none, null, hands({ steer: x }), 0.08);
      return mixer.target.steer;
    };
    expect(steer(0.2)).toBeLessThan(0.12);
    expect(steer(-1)).toBe(-1);
    mixer.read(none, { stick: hands({ steer: 0.05 }), digital: none }, null, 0.08);
    expect(mixer.target.steer).toBe(0);
  });

  it('ignores a trigger that does not come all the way back, and still gives full throttle', () => {
    const mixer = createMixer();
    const pull = (throttle: number, brake = 0): number[] => {
      mixer.read(none, { stick: hands({ throttle, brake }), digital: none }, null, 0.08);
      return [mixer.target.throttle, mixer.target.brake];
    };
    // Two hundredths of throttle used to roll the car off its slot before the tone: a jump start.
    expect(pull(0.02, 0.05)).toEqual([0, 0]);
    expect(pull(1, 1)).toEqual([1, 1]);
    expect(pull(0.3)[0]).toBeGreaterThan(0.15);
  });
});
