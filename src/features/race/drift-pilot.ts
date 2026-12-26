import type { Rng } from '@/shared';
import { clamp, lerp, wrap, wrapAngle } from '@/shared';
import type { LinePoint, Track } from '@/features/tracks';
import type { VehicleBody } from '@/features/vehicle-dynamics';

// Drives the drift car round a course the way a person would: the lock says how far across the car stands, and the gas how wide it runs.

export interface DriftHand {
  /** How far ahead the eyes are, s, and how hard the wheel answers. */
  readonly eyes: number;
  readonly hands: number;
  /** Speed at which the finger eases off, m/s. */
  readonly pace: number;
  /** A bend wider than this, 1/m, does not need all the lock. */
  readonly lazy: number;
  /** How long before the next bend the car is thrown over, s. */
  readonly early: number;
  /** Share of the lock used, and how far off the line the car is aimed at worst, m. */
  readonly lock: number;
  readonly stray: number;
}

/** The hand of a club driver, from 0 for a beginner to 1 for the best there is. */
export const handOf = (skill: number): DriftHand => ({ eyes: 0.5, hands: 4, pace: 5.4, lazy: 0.08, early: 0.1, lock: lerp(0.55, 1, skill), stray: lerp(1.4, 0, skill) });

export interface Company {
  readonly car: VehicleBody;
  readonly ahead: number;
}

export interface DriftPilot {
  /** What to do at this place on the course, with the other car of a battle so many metres ahead, or behind if less than 0. */
  think(s: number, other: Company | null): { readonly steer: number; readonly throttle: number };
  /** The same, with hands on a wheel and a trigger. */
  drive(s: number, other: Company | null, dt: number): void;
  /** Stands still although the finger is on the gas. */
  readonly stuck: boolean;
}

/** From one end to the other of the wheel, locks per second. */
const WHEEL = 9;
const FINGER = 9;
const LAUNCH = 2;
const LOOK = 0.05;
/** What a chaser leaves between the middles of the cars, m, and how it closes up. */
const GAP = 0.95;
const CLOSE_UP = 1.6;
/** From this gap on a leader slows down, by up to such a share, m. */
const LEFT_BEHIND = 2;
const WAITS = 0.45;

export const createDriftPilot = (track: Track, car: VehicleBody, hand: DriftHand, rng: Rng | null = null): DriftPilot => {
  const { center } = track;
  const { length } = center;
  const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  // The line: the nose to the clipping points, the tail along the zones, and across from one to the next.
  const stops = (track.marks ?? []).flatMap((m) => {
    const turn = m.kind === 'clip' ? m.side : -m.side;
    const offset = m.side * (m.out - (m.kind === 'clip' ? 0.15 : 0.85));
    return m.kind === 'clip' ? [{ s: m.from, offset, turn }] : [{ s: m.from, offset, turn }, { s: m.to, offset, turn }];
  });
  const aim = { offset: 0, turn: 0 };
  const lineAt = (at: number): typeof aim => {
    let i = stops.findIndex((b) => b.s > at);
    if (i < 0) i = 0;
    const b = stops[i];
    const a = stops[(i + stops.length - 1) % stops.length];
    if (!a || !b) return aim;
    const share = wrap(at - a.s, length) / Math.max(0.01, wrap(b.s - a.s, length));
    aim.offset = a.offset + (b.offset - a.offset) * share * share * (3 - 2 * share);
    aim.turn = share < 0.5 ? a.turn : b.turn;
    return aim;
  };
  const want = { steer: 0, throttle: 0 };
  let off = 0;
  let until = 0;
  let still = 0;
  let look = 0;
  let [steer, gas] = [0, 1];
  const soon = { steer: 0, gas: 1 };

  const think: DriftPilot['think'] = (s, other) => {
    const v = Math.hypot(car.velocity.x, car.velocity.z);
    const course = v > 0.5 ? Math.atan2(car.velocity.x, car.velocity.z) : car.yaw;
    const at = wrap(s + 0.6 + v * hand.eyes, length);
    center.at(at, p);
    const offset = lineAt(at).offset + off;
    const { turn } = lineAt(wrap(s + v * hand.early, length));
    const [dx, dz] = [p.x + p.tz * offset - car.position.x, p.z - p.tx * offset - car.position.z];
    // The bend that leads there, 1/m, positive to the left, and the one the car makes at this pace with all the lock on.
    const bend = (2 * Math.sin(wrapAngle(Math.atan2(dx, dz) - course))) / Math.hypot(dx, dz);
    const inwards = bend * turn;
    let most = Math.min(hand.pace, Math.sqrt(4.6 / Math.max(0.1, inwards)));
    if (other && other.ahead >= 0) most = Math.min(most + 0.4, Math.hypot(other.car.velocity.x, other.car.velocity.z) + (other.ahead - GAP) * CLOSE_UP);
    // Whoever leads sets a pace that the other can follow.
    else if (other) most *= 1 - WAITS * clamp((-other.ahead - LEFT_BEHIND) / LEFT_BEHIND, 0, 1);
    want.steer = (inwards < hand.lazy ? -turn * Math.max(-1, inwards * hand.hands) : -turn) * hand.lock;
    want.throttle = clamp((most - v) * 1.4 + 0.75, 0, 1);
    return want;
  };

  return {
    think,
    drive: (s, other, dt) => {
      if (rng && (until -= dt) <= 0) {
        off = rng.range(-hand.stray, hand.stray);
        until = rng.range(0.5, 1.4);
      }
      // A look every so often, and the hand follows one later.
      if ((look -= dt) <= 0) {
        look = LOOK;
        steer = soon.steer;
        gas = soon.gas;
        think(s, other);
        soon.steer = Math.abs(want.steer) < 0.4 * hand.lock ? 0 : Math.sign(want.steer) * hand.lock;
        soon.gas = want.throttle > 0.45 ? 1 : 0;
      }
      const { input } = car;
      // All the lock or none, and all the gas or none: halves only make the tail come back. The first metres go straight.
      const v = Math.hypot(car.velocity.x, car.velocity.z);
      input.steer += clamp((v < LAUNCH ? 0 : steer) - input.steer, -WHEEL * dt, WHEEL * dt);
      input.throttle += clamp(gas - input.throttle, -FINGER * dt, FINGER * dt);
      input.brake = 0;
      still = v < 0.3 && !car.held ? still + dt : 0;
    },
    get stuck() {
      return still > 1.5;
    },
  };
};
