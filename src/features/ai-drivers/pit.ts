import { wrap } from '@/shared';
import type { Track } from '@/features/tracks';
import type { VehicleBody } from '@/features/vehicle-dynamics';
import type { AiSituation, Rival } from './types';

/** Where across the track a driver wants to be and how fast at most. Refilled every step. */
export interface Plan {
  offset: number;
  cap: number;
  /** Speed over the planned one that the driver risks to get past another car, 1 = none. */
  push: number;
}

export interface PitPlanner {
  /** True while on the way to the box. */
  readonly pitting: boolean;
  /** True from the approach until the car is back on the track: traffic rules of the track do not apply. */
  readonly busy: boolean;
  /** Metres to the own box while heading there, otherwise Infinity. */
  readonly toBox: number;
  /** Called while the car is serviced or in a marshal's hands. True once there is enough on board to reach the flag. */
  held(now: AiSituation): boolean;
  /** Counts consumption, decides about a stop and, on one, takes over the plan. */
  update(dt: number, now: AiSituation, travelled: number, plan: Plan): void;
}

/** What a careful driver wants left in the tank at the flag, besides more than half a lap in case the race runs one longer. */
const MARGIN = 0.05;

/** Metres at either end of the lane without a divider. Running wide there, a driver steers straight back onto the track. */
const MOUTH = 4;

export const createPitPlanner = (track: Track, car: VehicleBody, box: number, rivals: readonly Rival[]): PitPlanner => {
  const lane = track.pit;
  const length = track.center.length;
  const side = lane.side;
  const stall = lane.boxes[box % lane.boxes.length];
  const laneLength = wrap(lane.exit - lane.entry, length);
  const half = track.center.at(stall?.s ?? lane.entry, { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 }).half;
  let mode: 'race' | 'going' | 'leaving' = 'race';
  let served = false;
  let toBox = Infinity;
  let waited = 0;
  // Consumption per metre, measured since the last fill.
  let rate = 0;
  let fullAt = -1;
  let fullFrom = 0;
  let last = 0;

  const signed = (a: number): number => a - length * Math.round(a / length);

  const consumption = (travelled: number): void => {
    const energy = car.powertrain.state.energy;
    if (fullAt < 0 || energy > last + 0.02) {
      fullAt = energy;
      fullFrom = travelled;
    }
    last = energy;
    const driven = travelled - fullFrom;
    if (driven > 20) rate = Math.max(0, (fullAt - energy) / driven);
  };

  /** Cars parked or crawling in the lane: go round them on the inside, never into them. */
  const laneTraffic = (now: AiSituation, plan: Plan, boxAhead: number): void => {
    for (let i = 0; i < rivals.length; i++) {
      const r = rivals[i] as Rival;
      if (r.car === car || r.offset * side < half) continue;
      const ds = signed(r.s - now.s);
      if (ds < -0.55 || ds > 2.6) continue;
      const speed = r.car.speed;
      if (speed < 0.7 && ds < boxAhead - 0.5) {
        plan.offset = side * (half + 0.4);
        plan.cap = Math.min(plan.cap, 1.8);
      } else if (ds > 0.1 && ds < 1.8 && Math.abs(r.offset - now.offset) < 0.4) {
        plan.cap = Math.min(plan.cap, Math.max(0, speed + (ds - 0.8) * 1.8));
      }
    }
  };

  /** Whether running cars are about to pass the exit. */
  const exitBusy = (now: AiSituation): boolean => {
    for (let i = 0; i < rivals.length; i++) {
      const r = rivals[i] as Rival;
      if (r.car === car || Math.abs(r.offset) > half) continue;
      const ds = signed(r.s - now.s);
      if (ds > -4.5 && ds < 0.6 && r.car.speed > 3) return true;
    }
    return false;
  };

  return {
    get pitting() {
      return mode === 'going';
    },
    get busy() {
      return mode !== 'race';
    },
    get toBox() {
      return toBox;
    },
    held: (now) => {
      if (mode === 'going' && stall && Math.abs(signed(stall.s - now.s)) < 0.75 && now.offset * side > half) served = true;
      else if (!served) {
        mode = 'race';
        toBox = Infinity;
      }
      return served && rate > 0 && car.powertrain.state.energy > MARGIN + rate * (now.remaining * 1.05 + length * 0.6);
    },
    update: (dt, now, travelled, plan) => {
      if (served) {
        served = false;
        mode = 'leaving';
        waited = 0;
        toBox = Infinity;
      }
      consumption(travelled);
      if (!stall) return;
      const past = wrap(now.s - lane.entry, length);
      const toEntry = length - past;
      const middle = lane.laneOffset(now.s);
      const inLane = middle !== 0 && now.offset * side > half && Math.abs(now.offset - middle) < 1.3;

      if (mode === 'race') {
        if (toEntry < 9 && toEntry > 0.2 && now.remaining > length * 0.5) {
          const energy = car.powertrain.state.energy;
          const spare = energy - 0.04;
          // Not enough for the rest of the race, and not enough to come round once more.
          const short = rate > 0 && spare < rate * Math.min(now.remaining, 1e6) && spare < rate * length * 1.45;
          if (short || energy < 0.1 || now.broken) mode = 'going';
        } else if (inLane && past > MOUTH) mode = 'leaving';
      }

      if (mode === 'going') {
        toBox = signed(stall.s - now.s);
        if (past >= laneLength) {
          if (toEntry < 11) {
            plan.offset = side * (half - 0.42);
            plan.cap = Math.min(plan.cap, Math.sqrt(9 + 9 * toEntry));
          } else mode = 'race';
          toBox = Infinity;
        } else if (toBox < -0.55) {
          mode = 'leaving';
          waited = 0;
          toBox = Infinity;
        } else if (past > MOUTH && past < laneLength - MOUTH && now.offset * side < half + 0.1) {
          // The divider is between us and the lane: try again next time round.
          mode = 'race';
          toBox = Infinity;
        } else {
          plan.offset = side * Math.max(half - 0.42, Math.abs(lane.laneOffset(now.s + 0.5)));
          plan.cap = Math.min(plan.cap, 2.8);
          if (toBox < 2) plan.cap = Math.min(plan.cap, toBox > 0.2 ? Math.sqrt(3 * (toBox - 0.2)) + 0.35 : 0);
          laneTraffic(now, plan, toBox);
        }
      }

      if (mode === 'leaving') {
        if (past >= laneLength - 0.4) mode = 'race';
        else {
          plan.offset = side * Math.max(half - 0.42, Math.abs(lane.laneOffset(now.s + 0.5)));
          if (past < laneLength - 1.5) plan.cap = Math.min(plan.cap, 3);
          laneTraffic(now, plan, Infinity);
          // Rejoin without blocking anyone, but do not wait all day.
          if (past > laneLength - 4.6 && past < laneLength - 2.6 && waited < 3 && exitBusy(now)) {
            waited += dt;
            plan.cap = Math.min(plan.cap, 0.8);
          }
        }
      }
    },
  };
};
