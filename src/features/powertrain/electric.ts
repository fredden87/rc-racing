import { clamp, clamp01, smoothstep } from '@/shared';
import type { ElectricSpec, Powertrain, PowertrainState } from './types';

const AMBIENT = 24;
const RAD_TO_RPM = 60 / (2 * Math.PI);

/** Open-circuit volts per cell: a small bump when full, a long plateau, then the cliff. */
export const cellVoltage = (charge: number): number =>
  3.55 + 0.3 * clamp01(charge) + 0.32 * smoothstep(0.75, 1, charge) - 0.55 * (1 - smoothstep(0, 0.14, charge));

/** Brushless motor on a LiPo pack: a DC machine with sag, current limit, heat and drag brake. */
export const createElectric = (spec: ElectricSpec): Powertrain => {
  const kt = 60 / (2 * Math.PI * spec.kv);
  const state: PowertrainState = {
    type: 'electric',
    rpm: 0,
    rpmMax: spec.kv * spec.cells * 4.17,
    load: 0,
    throttle: 0,
    gear: 1,
    clutch: 1,
    temperature: AMBIENT + 8,
    warnTemperature: 88,
    maxTemperature: 108,
    energy: 1,
    voltage: spec.cells * 4.17,
    running: true,
    derate: 0,
  };
  return {
    state,
    fuelMass: () => 0,
    step: (dt, throttle, brake, wheelSpeed, out) => {
      const w = wheelSpeed * spec.gearRatio;
      state.rpm = Math.abs(w) * RAD_TO_RPM;
      state.derate = smoothstep(state.warnTemperature, state.maxTemperature, state.temperature) * 0.55;
      const empty = state.energy <= 0 ? 0.22 : 1;
      const duty = clamp(throttle, -1, 1) * (1 - state.derate) * empty;
      state.throttle = Math.abs(duty);
      const open = cellVoltage(state.energy) * spec.cells;
      const limit = spec.maxCurrent * (1 - state.derate * 0.6);
      let current = 0;
      if (Math.abs(duty) > 0.01) {
        current = clamp((open * duty - w * kt) / spec.resistance, -limit, limit);
        // The controller freewheels instead of braking while the trigger is pulled.
        if (current * duty < 0) current = 0;
      } else if (brake < 0.01) {
        current = -clamp((w * kt * spec.dragBrake) / spec.resistance, -limit * 0.5, limit * 0.5);
      }
      const battery = Math.abs(current * duty);
      state.energy = Math.max(0, state.energy - (battery * dt) / spec.capacity);
      state.voltage = open - battery * spec.resistance * 0.6;
      state.load = clamp01(Math.abs(current) / spec.maxCurrent);
      state.temperature +=
        (current * current * spec.resistance * spec.heat -
          (state.temperature - AMBIENT) * spec.cooling * (1 + Math.abs(w) * 0.0006)) *
        dt;
      out.torque = current * kt * spec.gearRatio * 0.92;
      out.inertia = spec.rotorInertia * spec.gearRatio * spec.gearRatio;
    },
    addEnergy: (f) => {
      state.energy = clamp01(state.energy + f);
    },
    cool: (d) => {
      state.temperature = Math.max(AMBIENT, state.temperature - d);
    },
    start: () => undefined,
    startWarm: () => {
      state.temperature = AMBIENT + 14;
    },
  };
};
