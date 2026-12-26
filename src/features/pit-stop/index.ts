import type { Powertrain } from '@/features/powertrain';
import type { PitLane } from '@/features/tracks';

export const PIT_SPEED = 3.6;
const REFUEL_SECONDS = 4.6;
const SWAP_SECONDS = 6.4;
const CREW_SECONDS = 1.2;
/** Four wheels off and four on, once the tank or the pack is seen to. */
export const TYRE_SECONDS = 2.6;
const BOX_REACH = 0.55;
/** The crew takes this long to open the tank, and as long to close it again. */
const CAP_SECONDS = CREW_SECONDS / 2;

export interface PitStatus {
  /** Between the lane's entry and exit, beside the track. */
  inLane: boolean;
  /** Being worked on. */
  servicing: boolean;
  /** 0..1 of the current service. */
  progress: number;
  /** Completed stops. */
  stops: number;
  /** Metres to the car's own box while in the lane, positive ahead. */
  toBox: number;
}

export interface PitStop {
  readonly status: PitStatus;
  /**
   * One step. `offset` and `s` locate the car on the track. Returns 'start' or 'done' when that happens. A fresh pull
   * on the `throttle` calls a fuel stop off early, with what is in the tank by then.
   */
  step(dt: number, s: number, offset: number, half: number, speed: number, throttle: number, powertrain: Powertrain): 'start' | 'done' | null;
  /** Gives the crew more to do in the service that has just begun, once the tank or the pack is seen to. */
  alsoWork(seconds: number): void;
}

/** Fuel goes in by the second, a pack is swapped in one go. */
export const serviceSeconds = (powertrain: Powertrain): number =>
  CREW_SECONDS + (powertrain.state.type === 'nitro' ? REFUEL_SECONDS * (1 - powertrain.state.energy) : SWAP_SECONDS - CREW_SECONDS);

export const createPitStop = (lane: PitLane, box: number, length: number): PitStop => {
  const status: PitStatus = { inLane: false, servicing: false, progress: 0, stops: 0, toBox: Infinity };
  const target = lane.boxes[box % lane.boxes.length];
  if (!target) throw new Error('pit lane without boxes');
  let left = 0;
  let total = 0;
  let served = false;
  let rested = false;
  let short = false;
  /** Seconds at the end that belong to tyres and repairs. No throttle shortens those. */
  let more = 0;
  return {
    status,
    alsoWork: (seconds) => {
      more += seconds;
      total += seconds;
      left += seconds;
    },
    step: (dt, s, offset, half, speed, throttle, powertrain) => {
      const middle = lane.laneOffset(s);
      status.inLane = middle !== 0 && offset * lane.side > half && Math.abs(offset - middle) < 1.3;
      if (!status.inLane) {
        status.servicing = false;
        status.toBox = Infinity;
        served = false;
        return null;
      }
      const d = target.s - s;
      status.toBox = d - length * Math.round(d / length);
      if (status.servicing) {
        left -= dt;
        status.progress = Math.min(1, 1 - left / total);
        if (throttle < 0.1) rested = true;
        if (powertrain.state.type === 'nitro' && left < total - CAP_SECONDS && left > CAP_SECONDS + more) {
          powertrain.addEnergy(dt / REFUEL_SECONDS);
          if (rested && throttle > 0.5) {
            short = true;
            left = CAP_SECONDS + more;
          }
        }
        powertrain.cool(9 * dt);
        if (left > 0) return null;
        if (!short) powertrain.addEnergy(1);
        if (powertrain.state.type === 'electric') powertrain.cool(25);
        status.servicing = false;
        status.stops++;
        served = true;
        return 'done';
      }
      if (!served && speed < 0.45 && Math.abs(status.toBox) < BOX_REACH) {
        total = left = serviceSeconds(powertrain);
        status.servicing = true;
        rested = short = false;
        more = 0;
        status.progress = 0;
        return 'start';
      }
      return null;
    },
  };
};
