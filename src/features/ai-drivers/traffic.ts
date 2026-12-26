import type { VehicleBody } from '@/features/vehicle-dynamics';
import type { Plan } from './pit';
import type { Style } from './tuning';
import type { AiSituation, Rival } from './types';

const MAX_RIVALS = 8;
/** Between the middles of two cars, nose to tail and side by side with hardly any air, m. */
const CAR_LENGTH = 0.5;
const CAR_WIDTH = 0.34;
/** Braking a driver counts on behind somebody else, m/s2, and how far ahead a crossing of ways is seen, s. */
const EASY_BRAKE = 3;
const FORESIGHT = 0.7;
/** How much quicker a mate comes up before it is worth moving over for, m/s. */
const YIELD = 0.25;
const MOMENT = 0.3;

/** What the driver knows about the road ahead when judging other cars. */
export interface Road {
  /** Half width at the car. */
  half: number;
  /** Direction of travel of the track here. */
  tx: number;
  tz: number;
  /** Signed curvature of the next corner, positive to the left, and how far off it is. */
  turn: number;
  turnIn: number;
  /** Staggered start: every car races its own clock, so leave a gap rather than fight. */
  qualifying: boolean;
}

export interface Traffic {
  /** Keeps count of who is a lap up. Call every step, also while standing still. */
  follow(now: AiSituation, delta: number): void;
  /** Changes the plan to pass, give room, make way or hold a place. */
  apply(now: AiSituation, speed: number, road: Road, plan: Plan): void;
}

export const createTraffic = (car: VehicleBody, rivals: readonly Rival[], length: number, style: Style): Traffic => {
  /** Metres each rival has raced more than this driver. */
  const lead = new Float64Array(MAX_RIVALS);
  const lastS = new Float64Array(MAX_RIVALS);
  const known = new Uint8Array(MAX_RIVALS);
  let passing = -1;
  let passSide = 1;
  /** The driver's own team, -1 without one. Looked up on the way, as the others are not there yet when a driver is made. */
  let team: number | null = null;
  const ownTeam = (): number => {
    for (const r of rivals) if (r.car === car) return r.team ?? -1;
    return -1;
  };

  const signed = (a: number): number => a - length * Math.round(a / length);

  /** Whether the ways of both cars cross within so many seconds, from how fast they come together. */
  const converging = (r: Rival, apart: number, road: Road, seconds: number): boolean => {
    const across = (car.velocity.x - r.car.velocity.x) * road.tz - (car.velocity.z - r.car.velocity.z) * road.tx;
    return apart * across < 0 && Math.abs(across) * seconds > Math.abs(apart) - CAR_WIDTH;
  };

  return {
    follow: (now, delta) => {
      for (let i = 0; i < rivals.length && i < MAX_RIVALS; i++) {
        const r = rivals[i] as Rival;
        if (known[i] === 0) {
          known[i] = 1;
          lead[i] = signed(r.s - now.s);
        } else lead[i] = (lead[i] ?? 0) + signed(r.s - (lastS[i] ?? r.s)) - delta;
        lastS[i] = r.s;
      }
    },
    apply: (now, speed, road, plan) => {
      const room = Math.max(0.2, road.half - 0.26);
      let stillPassing = false;
      team ??= ownTeam();
      for (let i = 0; i < rivals.length && i < MAX_RIVALS; i++) {
        const r = rivals[i] as Rival;
        if (r.car === car || Math.abs(r.offset) > road.half + 0.3) continue;
        const ds = signed(r.s - now.s);
        if (ds < -3 || ds > 5) continue;
        const along = r.car.velocity.x * road.tx + r.car.velocity.z * road.tz;
        const closing = speed - along;
        const apart = now.offset - r.offset;

        if (Math.abs(ds) < 0.55) {
          // Alongside: leave a car's width, never lean on the other one.
          const away = apart >= 0 ? 1 : -1;
          if ((plan.offset - r.offset) * away < 0.46) plan.offset = Math.max(-room, Math.min(room, r.offset + away * 0.46));
          // Side by side it is now or never for whoever started the move.
          if (passing === i) {
            stillPassing = true;
            plan.push = style.push;
          }
          // Whoever has the nose in front and comes across gets the room: a lift, and the other one fits in.
          if (ds > 0.1 && (Math.abs(apart) < 0.3 || converging(r, apart, road, MOMENT))) plan.cap = Math.min(plan.cap, Math.max(1.5, along - 0.4));
          continue;
        }

        if (ds > 0) {
          // Somebody who comes across ends up in front of this car: where will both be by then?
          const meet = closing > 0.2 ? Math.max(0, ds - CAR_LENGTH) / closing : Infinity;
          const crossing = meet < FORESIGHT && converging(r, apart, road, Math.max(MOMENT, meet));
          // No faster than can still be slowed down to the other's pace.
          const keep = along + Math.sqrt(2 * EASY_BRAKE * Math.max(0, ds - CAR_LENGTH));
          if (crossing) plan.cap = Math.min(plan.cap, Math.max(1.6, keep));
          const reach = 1.3 + Math.max(0, closing) * 0.55;
          if (road.qualifying && along > speed * 0.75 && ds < 2.4 && along > 2) {
            plan.cap = Math.min(plan.cap, Math.max(speed * 0.8, along + (ds - 2)));
            continue;
          }
          if (ds > reach) continue;
          if (Math.abs(plan.offset - r.offset) > 0.55 && Math.abs(apart) > 0.4 && passing !== i) continue;
          // Which side has room for a car?
          const left = room - r.offset;
          const right = room + r.offset;
          if (passing !== i || (passSide > 0 ? left : right) < 0.4) {
            const inside = road.turn >= 0 ? 1 : -1;
            const roomInside = inside > 0 ? left : right;
            passSide = roomInside >= 0.5 ? inside : left >= right ? 1 : -1;
          }
          passing = i;
          stillPassing = true;
          plan.push = style.push;
          const free = passSide > 0 ? left : right;
          if (free >= 0.4) plan.offset = Math.max(-room, Math.min(room, r.offset + passSide * Math.min(free, 0.62)));
          // Not yet clear of the other car: do not run into the back of it.
          if (free < 0.4 || Math.abs(apart) < CAR_WIDTH) plan.cap = Math.min(plan.cap, Math.max(1.6, keep));
          continue;
        }

        const lapping = (lead[i] ?? 0) > length * 0.6;
        const mate = team >= 0 && r.team === team;
        if ((lapping && along > speed - 0.3) || (mate && !road.qualifying && along > speed + YIELD)) {
          // Make way for the leader, or for a mate who is quicker: lift slightly off line.
          plan.offset = Math.max(-room, Math.min(room, r.offset > now.offset ? r.offset - 0.6 : r.offset + 0.6));
          if (ds > -1.4) plan.cap = Math.min(plan.cap, Math.max(2, along - 0.6));
        } else if (style.hold > 0 && !lapping && !mate && !road.qualifying && ds > -1.5 && closing < 0.4 && road.turnIn > 1 && road.turnIn < 5) {
          // Hold the inside for the coming corner. One move, no weaving.
          plan.offset += (road.turn >= 0 ? 1 : -1) * style.hold;
          plan.offset = Math.max(-room, Math.min(room, plan.offset));
        }
      }
      if (!stillPassing) passing = -1;
    },
  };
};
