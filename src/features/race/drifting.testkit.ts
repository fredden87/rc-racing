import { clamp, createEventBus, FIXED_DT, wrap, wrapAngle } from '@/shared';
import { defaultSetup, DRIFTER } from '@/features/cars';
import { createRamp } from '@/features/input';
import type { LinePoint, Track } from '@/features/tracks';
import type { VehicleBody } from '@/features/vehicle-dynamics';
import { createDriftSession } from './drift';
import type { Session } from './types';

export interface Nerve {
  /** Keys that are on or off, looked at anew every so many steps and answered one look later. 0 for sticks. */
  readonly beat: number;
  /** How far ahead the eyes are, s, and how hard the wheel answers. */
  readonly eyes: number;
  readonly hands: number;
  /** Speed at which the finger eases off, m/s. */
  readonly pace: number;
  /** A bend wider than this, 1/m, does not need all the lock. */
  readonly lazy: number;
  /** How long before the next bend the car is thrown over, s. */
  readonly early: number;
}

/** Drives a run: holds the lock through each bend and sets how wide the car goes with the gas. */
export const driftRun = (track: Track, nerve: Nerve, laps = 3, each?: (session: Session, car: VehicleBody) => void, bus = createEventBus()): Session => {
  const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  const ramp = createRamp();
  const keys = { steer: 0, throttle: 0, brake: 0, directSteer: false, directPedals: false };
  let soon = { ...keys };
  let tick = 0;
  let s = 0;
  // The line: the nose to the clipping points, the tail along the zones, and across from one to the next.
  const { length } = track.center;
  const stops = (track.marks ?? []).flatMap((m) => {
    const turn = m.kind === 'clip' ? m.side : -m.side;
    const offset = m.side * (m.out - (m.kind === 'clip' ? 0.15 : 0.85));
    return m.kind === 'clip' ? [{ s: m.from, offset, turn }] : [{ s: m.from, offset, turn }, { s: m.to, offset, turn }];
  });
  const lineAt = (at: number): { offset: number; turn: number } => {
    const i = stops.findIndex((b) => b.s > at);
    const b = stops[i < 0 ? 0 : i];
    const a = stops[((i < 0 ? 0 : i) + stops.length - 1) % stops.length];
    if (!a || !b) return { offset: 0, turn: 0 };
    const share = wrap(at - a.s, length) / Math.max(0.01, wrap(b.s - a.s, length));
    return { offset: a.offset + (b.offset - a.offset) * share * share * (3 - 2 * share), turn: share < 0.5 ? a.turn : b.turn };
  };
  const think = (car: VehicleBody): { steer: number; throttle: number } => {
    const v = Math.hypot(car.velocity.x, car.velocity.z);
    const course = v > 0.5 ? Math.atan2(car.velocity.x, car.velocity.z) : car.yaw;
    const at = wrap(s + 0.6 + v * nerve.eyes, length);
    track.center.at(at, p);
    const { offset } = lineAt(at);
    const { turn } = lineAt(wrap(s + v * nerve.early, length));
    const [dx, dz] = [p.x + p.tz * offset - car.position.x, p.z - p.tx * offset - car.position.z];
    // The bend that leads there, 1/m, positive to the left, and the one the car makes at this pace with all the lock on.
    const bend = (2 * Math.sin(wrapAngle(Math.atan2(dx, dz) - course))) / Math.hypot(dx, dz);
    const inwards = bend * turn;
    const most = Math.min(nerve.pace, Math.sqrt(4.6 / Math.max(0.1, inwards)));
    // Lock says how far across the car stands, and the gas how wide it runs.
    return { steer: inwards < nerve.lazy ? -turn * Math.max(-1, inwards * nerve.hands) : -turn, throttle: clamp((most - v) * 1.4 + 0.75, 0, 1) };
  };
  const session = createDriftSession(
    {
      mode: 'drift',
      trackId: track.def.id,
      time: 'night',
      limit: { kind: 'laps', laps },
      start: 'grid',
      difficulty: 'easy',
      seed: 1,
      assists: { steering: 0, stability: 0 },
      entries: [{ name: 'You', driver: 'player', carId: DRIFTER.id, power: 'electric', setup: defaultSetup(DRIFTER), look: { livery: '', custom: null, number: 7 }, skill: 0 }],
    },
    bus,
    (car) => {
      s = session.player?.s ?? 0;
      const want = nerve.beat === 0 || tick % nerve.beat === 0 ? think(car) : null;
      tick++;
      if (nerve.beat === 0 && want) {
        Object.assign(car.input, { steer: clamp(want.steer, -1, 1), throttle: want.throttle, brake: 0 });
        return;
      }
      if (want) {
        Object.assign(keys, soon);
        soon = { ...keys, steer: Math.abs(want.steer) < 0.4 ? 0 : Math.sign(want.steer), throttle: want.throttle > 0.45 ? 1 : 0 };
      }
      ramp.step(FIXED_DT, keys, 1);
      Object.assign(car.input, { steer: ramp.steer, throttle: ramp.throttle, brake: 0 });
    },
    track,
  );
  const me = session.player;
  for (let i = 0; i < 240 * 200 && session.phase !== 'finished'; i++) {
    session.step(FIXED_DT);
    if (me) each?.(session, me.car);
  }
  return session;
};
