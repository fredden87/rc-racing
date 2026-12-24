import type { PowertrainState } from '@/features/powertrain';
import { clamp01, lerp, smoothstep } from '@/shared';
import type { EngineParams } from './engine-core';

/** A two-stroke fires once per turn. */
export const firingFrequency = (rpm: number): number => rpm / 60;
/** A two-pole brushless motor commutates six times per turn. */
export const commutationFrequency = (rpm: number): number => (rpm / 60) * 6;

/** Seconds from the start of a session until a nitro engine idles cleanly. */
export const START_SECONDS = 2.4;

export const createEngineParams = (): EngineParams => ({
  kind: 0,
  rpm: 0,
  throttle: 0,
  load: 0,
  clutch: 0,
  gear: 1,
  pitch: 1,
  crank: 0,
  firing: 0,
  misfire: 0,
  level: 0,
  idleRpm: 7000,
  peakRpm: 27000,
});

/** Fills `out` from what the powertrain does right now. Level and pitch are left to the mixer. */
export const engineFromState = (state: PowertrainState, idleRpm: number, peakRpm: number, out: EngineParams): EngineParams => {
  const nitro = state.type === 'nitro';
  out.kind = nitro ? 0 : 1;
  out.rpm = state.rpm;
  out.throttle = state.throttle;
  out.load = state.load;
  out.clutch = state.clutch;
  out.gear = state.gear;
  out.misfire = 0;
  out.idleRpm = idleRpm;
  out.peakRpm = peakRpm;
  // A nitro engine that is turning but not running is on the starter.
  out.crank = nitro && !state.running && state.rpm > 500 ? 1 : 0;
  out.firing = state.running ? 1 : 0;
  return out;
};

/**
 * The pit-lane start every nitro session opens with, `age` seconds in: the starter box whirrs, the
 * engine coughs a few times and settles. Overrides `out` while it lasts.
 */
export const startSequence = (age: number, out: EngineParams): EngineParams => {
  if (age >= START_SECONDS || out.kind !== 0) return out;
  // The driver is already on the throttle: play the real engine.
  if (age >= 1.2 && out.firing === 1 && out.throttle > 0.05) return out;
  if (age < 0.25) {
    out.crank = 0;
    out.firing = 0;
    out.rpm = 0;
    out.throttle = 0;
    out.load = 0;
    return out;
  }
  if (age < 1.2) {
    out.crank = 1;
    out.firing = 0;
    out.rpm = 2400 + 500 * Math.sin(age * 23);
    out.throttle = 0;
    out.load = 0;
    return out;
  }
  const catching = clamp01((age - 1.2) / (START_SECONDS - 1.2));
  out.crank = 1 - smoothstep(0, 0.45, catching);
  out.firing = 1;
  out.misfire = 0.7 * (1 - smoothstep(0.2, 0.85, catching));
  // A blip on the throttle to clear the cylinder, then down to idle.
  const blip = Math.sin(Math.PI * smoothstep(0.35, 1, catching));
  out.rpm = lerp(3500, out.idleRpm, smoothstep(0, 0.4, catching)) + blip * out.idleRpm * 0.9;
  out.throttle = blip * 0.55;
  out.load = blip * 0.3;
  out.clutch = 0;
  return out;
};
