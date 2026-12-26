import type { ContactKind } from '@/features/vehicle-dynamics';
import type { Quat, Vec3 } from '@/shared';
import { clamp, quat, set3, vec3 } from '@/shared';

export const REPLAY_HZ = 30;
const REPLAY_SECONDS = 90;

export interface WheelSample {
  compression: number;
  steer: number;
  bend: number;
  angle: number;
  omega: number;
  load: number;
  slip: number;
  slideSpeed: number;
  surface: number;
  grounded: boolean;
}

/** Everything about one car that the replay needs to show and hear it again. */
export interface CarSample {
  readonly position: Vec3;
  readonly rotation: Quat;
  readonly velocity: Vec3;
  readonly angularVelocity: Vec3;
  readonly wheels: readonly [WheelSample, WheelSample, WheelSample, WheelSample];
  rpm: number;
  throttle: number;
  load: number;
  clutch: number;
  gear: number;
  temperature: number;
  energy: number;
  running: boolean;
  steerInput: number;
  throttleInput: number;
  brakeInput: number;
  airTime: number;
  place: number;
  /** The tyres on the car, as their place in `TIRES`. */
  tire: number;
}

export interface ReplayEvent {
  /** Seconds from the oldest held frame. */
  readonly time: number;
  readonly car: number;
  readonly kind: ContactKind;
  readonly speed: number;
  readonly point: Readonly<Vec3>;
}

/** A car handed to a turn marshal. */
export interface MarshalCall {
  /** Seconds from the oldest held frame. */
  readonly time: number;
  readonly car: number;
  readonly post: number;
  /** From the call until the car is back on the track. */
  readonly seconds: number;
}

export interface Recorder {
  readonly cars: number;
  /** Frames held. */
  readonly frames: number;
  /** Seconds held. */
  readonly duration: number;
  /** Appends one frame; `read` fills the sample of each car. */
  push(read: (car: number, out: CarSample) => void): void;
  /** State of a car `time` seconds after the oldest held frame, interpolated. */
  sample(time: number, car: number, out: CarSample): CarSample;
  airTimeAt(frame: number, car: number): number;
  placeAt(frame: number, car: number): number;
  /** Records a hit at the newest frame. */
  mark(car: number, kind: ContactKind, speed: number, point: Readonly<Vec3>): void;
  /** Hits inside the held window, oldest first. */
  events(): ReplayEvent[];
  /** Calls `visit` for the hits with from < time <= to. No allocation. */
  eventsBetween(from: number, to: number, visit: (e: ReplayEvent) => void): void;
  /** Records a call for a marshal at the newest frame. */
  call(car: number, post: number, seconds: number): void;
  /** Calls inside the held window with from < time <= to, oldest first. */
  callsBetween(from: number, to: number): MarshalCall[];
  clear(): void;
}

const wheel = (): WheelSample => ({ compression: 0, steer: 0, bend: 0, angle: 0, omega: 0, load: 0, slip: 0, slideSpeed: 0, surface: 0, grounded: false });

export const createCarSample = (): CarSample => ({
  position: vec3(),
  rotation: quat(),
  velocity: vec3(),
  angularVelocity: vec3(),
  wheels: [wheel(), wheel(), wheel(), wheel()],
  rpm: 0,
  throttle: 0,
  load: 0,
  clutch: 0,
  gear: 1,
  temperature: 0,
  energy: 1,
  running: false,
  steerInput: 0,
  throttleInput: 0,
  brakeInput: 0,
  airTime: 0,
  place: 1,
  tire: 0,
});

const WHEEL = 10;
const WHEELS_AT = 13;
const STATE_AT = WHEELS_AT + 4 * WHEEL;
const AIR_AT = STATE_AT + 11;
const PLACE_AT = AIR_AT + 1;
const TIRE_AT = PLACE_AT + 1;
const STRIDE = TIRE_AT + 1;
/** A car that moves further than this between two frames was carried, not driven. */
const TELEPORT = 1.6;
const REPEAT = 0.15;
const MAX_EVENTS = 600;

interface Stored {
  tick: number;
  time: number;
  car: number;
  kind: ContactKind;
  speed: number;
  readonly point: Vec3;
}

export const createRecorder = (cars: number, seconds = REPLAY_SECONDS): Recorder => {
  const capacity = Math.round(seconds * REPLAY_HZ) + 1;
  const data = new Float32Array(capacity * cars * STRIDE);
  const scratch = createCarSample();
  const stored: Stored[] = [];
  let calls: { tick: number; car: number; post: number; seconds: number }[] = [];
  let total = 0;
  let count = 0;

  const offset = (frame: number, car: number): number => (((total - count + frame) % capacity) * cars + car) * STRIDE;

  const write = (o: number, s: CarSample): void => {
    data[o] = s.position.x;
    data[o + 1] = s.position.y;
    data[o + 2] = s.position.z;
    data[o + 3] = s.rotation.x;
    data[o + 4] = s.rotation.y;
    data[o + 5] = s.rotation.z;
    data[o + 6] = s.rotation.w;
    data[o + 7] = s.velocity.x;
    data[o + 8] = s.velocity.y;
    data[o + 9] = s.velocity.z;
    data[o + 10] = s.angularVelocity.x;
    data[o + 11] = s.angularVelocity.y;
    data[o + 12] = s.angularVelocity.z;
    for (let i = 0; i < 4; i++) {
      const w = s.wheels[i] as WheelSample;
      const p = o + WHEELS_AT + i * WHEEL;
      data[p] = w.compression;
      data[p + 1] = w.steer;
      data[p + 2] = w.angle;
      data[p + 3] = w.omega;
      data[p + 4] = w.load;
      data[p + 5] = w.slip;
      data[p + 6] = w.slideSpeed;
      data[p + 7] = w.surface;
      data[p + 8] = w.grounded ? 1 : 0;
      data[p + 9] = w.bend;
    }
    const q = o + STATE_AT;
    data[q] = s.rpm;
    data[q + 1] = s.throttle;
    data[q + 2] = s.load;
    data[q + 3] = s.clutch;
    data[q + 4] = s.gear;
    data[q + 5] = s.temperature;
    data[q + 6] = s.energy;
    data[q + 7] = s.running ? 1 : 0;
    data[q + 8] = s.steerInput;
    data[q + 9] = s.throttleInput;
    data[q + 10] = s.brakeInput;
    data[o + AIR_AT] = s.airTime;
    data[o + PLACE_AT] = s.place;
    data[o + TIRE_AT] = s.tire;
  };

  const at = (i: number): number => data[i] ?? 0;

  const sample = (time: number, car: number, out: CarSample): CarSample => {
    if (count === 0) return out;
    const f = clamp(time * REPLAY_HZ, 0, count - 1);
    const i = Math.floor(f);
    let t = f - i;
    const a = offset(i, car);
    const b = offset(Math.min(i + 1, count - 1), car);
    const jumped = Math.hypot(at(b) - at(a), at(b + 1) - at(a + 1), at(b + 2) - at(a + 2)) > TELEPORT;
    const frac = t;
    if (jumped) t = t < 0.5 ? 0 : 1;
    const near = t < 0.5 ? a : b;
    const mix = (k: number): number => at(a + k) + (at(b + k) - at(a + k)) * t;
    set3(out.position, mix(0), mix(1), mix(2));
    const dot = at(a + 3) * at(b + 3) + at(a + 4) * at(b + 4) + at(a + 5) * at(b + 5) + at(a + 6) * at(b + 6);
    const sign = dot < 0 ? -1 : 1;
    const q = out.rotation;
    q.x = at(a + 3) * (1 - t) + at(b + 3) * sign * t;
    q.y = at(a + 4) * (1 - t) + at(b + 4) * sign * t;
    q.z = at(a + 5) * (1 - t) + at(b + 5) * sign * t;
    q.w = at(a + 6) * (1 - t) + at(b + 6) * sign * t;
    const l = Math.hypot(q.x, q.y, q.z, q.w) || 1;
    q.x /= l;
    q.y /= l;
    q.z /= l;
    q.w /= l;
    set3(out.velocity, mix(7), mix(8), mix(9));
    set3(out.angularVelocity, mix(10), mix(11), mix(12));
    for (let k = 0; k < 4; k++) {
      const w = out.wheels[k] as WheelSample;
      const p = WHEELS_AT + k * WHEEL;
      w.compression = mix(p);
      w.steer = mix(p + 1);
      // Wheels turn several times between frames, so the angle runs on from the earlier one.
      w.angle = (at(a + p + 2) + (at(a + p + 3) * frac) / REPLAY_HZ) % (Math.PI * 2);
      w.omega = mix(p + 3);
      w.load = mix(p + 4);
      w.slip = mix(p + 5);
      w.slideSpeed = mix(p + 6);
      w.surface = at(near + p + 7);
      w.grounded = at(near + p + 8) > 0.5;
      w.bend = at(near + p + 9);
    }
    out.rpm = mix(STATE_AT);
    out.throttle = mix(STATE_AT + 1);
    out.load = mix(STATE_AT + 2);
    out.clutch = mix(STATE_AT + 3);
    out.gear = at(near + STATE_AT + 4);
    out.temperature = mix(STATE_AT + 5);
    out.energy = mix(STATE_AT + 6);
    out.running = at(near + STATE_AT + 7) > 0.5;
    out.steerInput = mix(STATE_AT + 8);
    out.throttleInput = mix(STATE_AT + 9);
    out.brakeInput = mix(STATE_AT + 10);
    out.airTime = at(near + AIR_AT);
    out.place = at(near + PLACE_AT);
    out.tire = at(near + TIRE_AT);
    return out;
  };

  const oldest = (): number => total - count;
  const retime = (): void => {
    const first = oldest();
    let gone = 0;
    while (gone < stored.length && (stored[gone] as Stored).tick < first) gone++;
    if (gone > 0) stored.splice(0, gone);
    for (const e of stored) e.time = (e.tick - first) / REPLAY_HZ;
  };

  return {
    cars,
    get frames() {
      return count;
    },
    get duration() {
      return count > 1 ? (count - 1) / REPLAY_HZ : 0;
    },
    push: (read) => {
      const slot = total % capacity;
      for (let car = 0; car < cars; car++) {
        read(car, scratch);
        write((slot * cars + car) * STRIDE, scratch);
      }
      total++;
      count = Math.min(count + 1, capacity);
    },
    sample,
    airTimeAt: (frame, car) => at(offset(frame, car) + AIR_AT),
    placeAt: (frame, car) => at(offset(frame, car) + PLACE_AT),
    mark: (car, kind, speed, point) => {
      const tick = Math.max(0, total - 1);
      for (let i = stored.length - 1; i >= 0; i--) {
        const e = stored[i] as Stored;
        if ((tick - e.tick) / REPLAY_HZ > REPEAT) break;
        if (e.car === car && e.kind === kind) {
          e.speed = Math.max(e.speed, speed);
          return;
        }
      }
      stored.push({ tick, time: 0, car, kind, speed, point: vec3(point.x, point.y, point.z) });
      if (stored.length > MAX_EVENTS) stored.shift();
    },
    events: () => {
      retime();
      return [...stored];
    },
    eventsBetween: (from, to, visit) => {
      const first = oldest();
      for (const e of stored) {
        const time = (e.tick - first) / REPLAY_HZ;
        if (time <= from || time > to) continue;
        e.time = time;
        visit(e);
      }
    },
    call: (car, post, seconds) => {
      calls = calls.filter((c) => c.tick >= oldest());
      calls.push({ tick: Math.max(0, total - 1), car, post, seconds });
    },
    callsBetween: (from, to) =>
      calls
        .map(({ tick, car, post, seconds }) => ({ time: (tick - oldest()) / REPLAY_HZ, car, post, seconds }))
        .filter((c) => c.time >= 0 && c.time > from && c.time <= to),
    clear: () => {
      calls = [];
      total = 0;
      count = 0;
      stored.length = 0;
    },
  };
};
