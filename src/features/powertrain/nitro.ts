import { clamp, clamp01, damp, lerp, smoothstep } from '@/shared';
import type { NitroSpec, Powertrain, PowertrainState } from './types';

const AMBIENT = 24;
const RAD_TO_RPM = 60 / (2 * Math.PI);
const CRANK_TIME = 1.2;
/** Wheel speed from which a car counts as rolling, rad/s, and where the revs are then kept, as a share of the clutch's bite. */
const ROLLING = 15;
const READY = 0.98;

/** Two-stroke torque as a fraction of the peak: lazy below the pipe, then it comes alive. */
const torqueCurve = (spec: NitroSpec, rpm: number): number => {
  const onPipe = smoothstep(spec.peakRpm * 0.42, spec.peakRpm * 0.92, rpm);
  const over = smoothstep(spec.peakRpm * 1.12, spec.maxRpm, rpm);
  return (0.6 + 0.4 * onPipe) * (1 - 0.8 * over);
};

/** Glow engine with carburettor lag, centrifugal clutch, automatic two-speed, fuel and heat. */
export const createNitro = (spec: NitroSpec): Powertrain => {
  let crank = 0;
  let shiftTimer = 0;
  const state: PowertrainState = {
    type: 'nitro',
    rpm: 0,
    rpmMax: spec.maxRpm,
    load: 0,
    throttle: 0,
    gear: 1,
    clutch: 0,
    temperature: AMBIENT + 20,
    warnTemperature: 128,
    maxTemperature: 152,
    energy: 1,
    voltage: 0,
    running: false,
    derate: 0,
  };
  return {
    state,
    fuelMass: () => state.energy * spec.tankMass,
    step: (dt, throttle, brake, wheelSpeed, out, keepRevs = false) => {
      out.torque = 0;
      out.inertia = 0;
      if (crank > 0) {
        crank -= dt;
        state.rpm = 2600 + 900 * Math.sin(crank * 40);
        if (crank <= 0) {
          state.running = true;
          state.rpm = spec.idleRpm * 1.7;
        }
      }
      if (!state.running) {
        if (crank <= 0) state.rpm = Math.max(0, state.rpm - 9000 * dt);
        state.load = 0;
        state.clutch = 0;
        state.throttle = 0;
        state.temperature += (AMBIENT - state.temperature) * 0.004 * dt;
        return;
      }
      state.derate = smoothstep(state.warnTemperature, state.maxTemperature, state.temperature) * 0.5;
      const starving = state.energy <= 0;
      // Reverse uses the clutch side of the box: slow, but it gets you off a pipe.
      const reverse = throttle < 0;
      const target = Math.min(Math.abs(throttle), reverse ? 0.45 : 1) * (starving ? 0.16 : 1);
      state.throttle += (target - state.throttle) * damp(1 / spec.lag, dt);

      shiftTimer = Math.max(0, shiftTimer - dt);
      const forward = Math.max(0, wheelSpeed) * RAD_TO_RPM;
      if (shiftTimer === 0) {
        if (state.gear === 1 && forward * spec.ratios[0] > spec.shiftRpm) {
          state.gear = 2;
          shiftTimer = 0.25;
        } else if (state.gear === 2 && forward * spec.ratios[0] < spec.shiftRpm * 0.72) {
          state.gear = 1;
          shiftTimer = 0.25;
        }
      }
      const ratio = (state.gear === 1 ? spec.ratios[0] : spec.ratios[1]) * (reverse ? -1 : 1);
      const power = (1 - state.derate) * torqueCurve(spec, state.rpm);
      const idle = clamp((spec.idleRpm - state.rpm) / spec.idleRpm, 0, 1) * 0.5;
      const friction = 0.1 + 0.16 * (state.rpm / spec.maxRpm);
      const crankTorque = spec.peakTorque * (Math.max(state.throttle * power, idle) * 1.12 - friction * (1 - state.throttle));

      // Shoes swing out with rpm. Capacity grows with the square of speed above the bite point.
      const over = Math.max(0, state.rpm / spec.clutchRpm - 1);
      const capacity = brake > 0.05 ? 0 : spec.peakTorque * 9 * over * over;
      const wheelRpm = wheelSpeed * ratio * RAD_TO_RPM;
      const slip = state.rpm - wheelRpm;
      // Torque that would lock engine and wheels together within a few steps.
      const lock = (slip / RAD_TO_RPM) * spec.crankInertia * 60 + crankTorque;
      const through = clamp(lock, -capacity, capacity);
      state.clutch = capacity > 0 ? clamp01(1 - Math.abs(slip) / 6000) * clamp01(over * 4) : 0;
      // One trigger does both, so nobody holds the revs up while braking.
      const ready = keepRevs && !starving && !reverse && wheelSpeed > ROLLING && brake <= 0.05;
      state.rpm = clamp(
        state.rpm + ((crankTorque - through) / spec.crankInertia) * RAD_TO_RPM * dt,
        ready ? spec.clutchRpm * READY : spec.idleRpm * 0.6,
        spec.maxRpm * 1.06,
      );
      state.load = clamp01(state.throttle * lerp(0.6, 1, state.clutch));
      const work = state.throttle * (state.rpm / spec.maxRpm);
      state.energy = Math.max(0, state.energy - (0.06 + work * 1.15) * spec.burn * dt);
      state.temperature +=
        ((18 + 100 * work * (0.5 + 0.5 * state.throttle)) * spec.heat -
          (state.temperature - AMBIENT) * spec.cooling * (1 + Math.abs(wheelSpeed) * 0.0022)) *
        dt;
      out.torque = through * ratio * 0.9;
      out.inertia = 0;
    },
    addEnergy: (f) => {
      state.energy = clamp01(state.energy + f);
    },
    cool: (d) => {
      state.temperature = Math.max(AMBIENT, state.temperature - d);
    },
    start: () => {
      if (!state.running && crank <= 0) crank = CRANK_TIME;
    },
    startWarm: () => {
      crank = 0;
      state.running = true;
      state.rpm = spec.idleRpm;
      state.temperature = 92;
    },
  };
};
