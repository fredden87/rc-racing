import { describe, expect, it } from 'vitest';
import type { EngineCore, EngineParams } from './engine-core';
import { createEngineCore } from './engine-core';
import { createEngineParams, START_SECONDS, startSequence } from './engine-params';
import { BPM, grooveStep } from './groove';
import { ambiencePlan, attenuation, chooseVoices, dopplerRatio, panOf, sliderGain } from './mix';

/** A two-stroke fires once per turn. */
const firingFrequency = (rpm: number): number => rpm / 60;
/** A two-pole brushless motor commutates six times per turn. */
const commutationFrequency = (rpm: number): number => (rpm / 60) * 6;

const RATE = 48000;

const params = (changes: Partial<EngineParams>): EngineParams => ({
  ...createEngineParams(),
  rpm: 18000,
  throttle: 1,
  load: 0.8,
  clutch: 1,
  firing: 1,
  level: 1,
  ...changes,
});

const render = (core: EngineCore, seconds: number): Float32Array => {
  const out = new Float32Array(Math.round(seconds * RATE));
  for (let i = 0; i < out.length; i += 128) {
    const block = out.subarray(i, i + 128);
    core.render(block, block.length);
  }
  return out;
};

const peak = (a: Float32Array): number => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const rms = (a: Float32Array): number => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
const biggestStep = (a: Float32Array): number => a.reduce((m, v, i) => (i === 0 ? m : Math.max(m, Math.abs(v - (a[i - 1] ?? 0)))), 0);

/** Correlation of the signal with itself `lag` samples later, 1 = identical. */
const repeats = (a: Float32Array, lag: number): number => {
  let same = 0;
  let power = 0;
  for (let i = 0; i + lag < a.length; i++) {
    same += (a[i] ?? 0) * (a[i + lag] ?? 0);
    power += (a[i] ?? 0) ** 2;
  }
  return same / power;
};

/** Strength of one frequency (Goertzel). */
const tone = (a: Float32Array, hz: number): number => {
  const k = 2 * Math.cos((2 * Math.PI * hz) / RATE);
  let s1 = 0;
  let s2 = 0;
  for (const v of a) {
    const s = v + k * s1 - s2;
    s2 = s1;
    s1 = s;
  }
  return Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - k * s1 * s2)) / a.length;
};

const settled = (p: EngineParams, seed = 1): Float32Array => {
  const core = createEngineCore(RATE, seed);
  core.set(p);
  render(core, 0.5);
  return render(core, 0.5);
};

describe('engine synthesis', () => {
  it('fires once per turn on nitro', () => {
    expect(firingFrequency(7000)).toBeCloseTo(116.7, 1);
    expect(firingFrequency(35000)).toBeCloseTo(583.3, 1);
    const period = RATE / firingFrequency(18000);
    const sound = settled(params({}));
    expect(repeats(sound, period)).toBeGreaterThan(0.6);
    expect(repeats(sound, period)).toBeGreaterThan(repeats(sound, Math.round(period * 1.5)) + 0.3);
  });

  it('whines at the commutation frequency on electric, well below the nitro', () => {
    const sound = settled(params({ kind: 1 }));
    const f = commutationFrequency(18000);
    expect(tone(sound, f)).toBeGreaterThan(5 * tone(sound, f * 1.11));
    expect(rms(sound)).toBeLessThan(0.6 * rms(settled(params({}))));
    expect(rms(sound)).toBeGreaterThan(0.02);
  });

  it('keeps the pitch of the electric whine when the driver lifts', () => {
    const f = commutationFrequency(12000);
    const lifted = settled(params({ kind: 1, rpm: 12000, throttle: 0, load: 0 }));
    for (const other of [1.5, 1.11, 0.5]) expect(tone(lifted, f)).toBeGreaterThan(3 * tone(lifted, f * other));
  });

  it('never clips and does not click when everything changes at once', () => {
    for (const kind of [0, 1]) {
      const core = createEngineCore(RATE, 7);
      core.set(params({ kind, rpm: 8000, throttle: 0.2, load: 0.2 }));
      render(core, 0.3);
      const low = render(core, 0.3);
      core.set(params({ kind, rpm: 32000 }));
      const rise = render(core, 0.3);
      const high = render(core, 0.3);
      core.set(params({ kind, rpm: 24000, gear: 2, throttle: 0, load: 0 }));
      const shift = render(core, 0.3);
      core.set(params({ kind, level: 0 }));
      const fade = render(core, 0.4);
      const limit = 1.6 * Math.max(biggestStep(low), biggestStep(high));
      for (const part of [low, rise, high, shift, fade]) {
        expect(peak(part)).toBeLessThanOrEqual(0.9);
        expect(biggestStep(part)).toBeLessThan(limit);
      }
      expect(peak(render(core, 0.1))).toBe(0);
    }
  });

  it('runs from its own source text, as it must inside the worklet', () => {
    const copy = new Function(`return (${createEngineCore.toString()})`) as () => typeof createEngineCore;
    const core = copy()(RATE, 3);
    core.set(params({}));
    const out = render(core, 0.2);
    expect(rms(out)).toBeGreaterThan(0.05);
    expect(out.every(Number.isFinite)).toBe(true);
  });

  it('starts with the starter box, coughs and settles to idle', () => {
    const at = (age: number): EngineParams => startSequence(age, params({ rpm: 7000, throttle: 0, load: 0 }));
    expect(at(0).firing).toBe(0);
    expect(at(0.6).crank).toBe(1);
    expect(at(0.6).firing).toBe(0);
    expect(at(1.4).firing).toBe(1);
    expect(at(1.4).misfire).toBeGreaterThan(0.4);
    expect(at(START_SECONDS + 0.1)).toMatchObject({ rpm: 7000, crank: 0, firing: 1, misfire: 0 });
    expect(startSequence(0.5, params({ kind: 1 })).firing).toBe(1);
  });
});

describe('mix', () => {
  it('is quieter with distance and pitched by motion', () => {
    expect(attenuation(0.5)).toBe(1);
    expect(attenuation(10)).toBeLessThan(attenuation(3));
    expect(dopplerRatio(-15)).toBeGreaterThan(1);
    expect(dopplerRatio(15)).toBeLessThan(1);
    expect(panOf(3, 0, 1, 0)).toBeGreaterThan(0.5);
    expect(panOf(-3, 0, 1, 0)).toBeLessThan(-0.5);
    expect(sliderGain(0.5)).toBe(0.25);
  });

  it('gives voices to the player and the four nearest, without flapping', () => {
    const audible = [false, false, false, false, false, false];
    chooseVoices([30, 2, 3, 4, 5, 6], 0, 4, audible);
    expect(audible).toEqual([true, true, true, true, true, false]);
    chooseVoices([30, 2, 3, 4, 5.2, 5], 0, 4, audible);
    expect(audible).toEqual([true, true, true, true, true, false]);
    chooseVoices([30, 2, 3, 4, 7, 5], 0, 4, audible);
    expect(audible).toEqual([true, true, true, true, false, true]);
  });

  it('dresses each venue differently', () => {
    expect(ambiencePlan('beach', 'noon').sea).toBe(1);
    expect(ambiencePlan('hall', 'noon')).toMatchObject({ birds: 0, wind: 0, fans: 1 });
    expect(ambiencePlan('arena', 'night')).toMatchObject({ birds: 0, wind: 0, crickets: 0, generator: 0, crowd: 1 });
    expect(ambiencePlan('hall', 'noon').reverb).toBeGreaterThan(ambiencePlan('claypark', 'noon').reverb);
    expect(ambiencePlan('pitch', 'noon').crowd).toBeGreaterThan(ambiencePlan('claypark', 'noon').crowd);
    expect(ambiencePlan('floodlit', 'night').crickets).toBe(1);
    expect(ambiencePlan('claypark', 'morning').birds).toBeGreaterThan(ambiencePlan('claypark', 'dusk').birds);
  });

  it('plays a slow groove that does not repeat bar for bar', () => {
    expect(BPM).toBeLessThan(110);
    expect(grooveStep(0).map((n) => n.voice)).toContain('kick');
    expect(grooveStep(40)).toEqual(grooveStep(40));
    const loopOf = (from: number): string => JSON.stringify(Array.from({ length: 64 }, (_, i) => grooveStep(from + i)));
    expect(loopOf(0)).not.toBe(loopOf(64));
    expect(loopOf(64)).not.toBe(loopOf(128));
  });
});
