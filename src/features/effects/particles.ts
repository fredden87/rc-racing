/** A fixed pool of particles in flat arrays, laid out so the arrays are the instance buffers. */
import type { Rng } from '@/shared';

export interface ParticleKind {
  /** Seconds, shortest and longest. */
  readonly life: readonly [number, number];
  /** Diameter in metres at birth and at death. */
  readonly size: readonly [number, number];
  readonly alpha: number;
  /** How fast the air stops it, 1/s. */
  readonly drag: number;
  /** m/s2 downwards, negative rises. */
  readonly gravity: number;
  /** Fraction of the fall speed kept when it hits the ground. */
  readonly bounce: number;
  /** Length over width. */
  readonly aspect: number;
  /** Turn speed, rad/s. */
  readonly spin: number;
}

/** Where and how the next particle starts. Fill it in and call `spawn`: nothing is allocated. */
export interface Emission {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Linear RGB. */
  r: number;
  g: number;
  b: number;
  /** Height of the ground below. */
  ground: number;
  alpha: number;
  size: number;
}

export interface Particles {
  readonly capacity: number;
  /** Particles beyond this many replace older ones. */
  limit: number;
  /** Alive now; they fill the front of the arrays. */
  readonly count: number;
  /** xyz. */
  readonly center: Float32Array;
  readonly velocity: Float32Array;
  /** rgb. */
  readonly color: Float32Array;
  /** size, alpha, angle, seed. */
  readonly data: Float32Array;
  /** ground height, aspect. */
  readonly extra: Float32Array;
  spawn(kind: ParticleKind, from: Readonly<Emission>, rng: Rng): void;
  /** Ages, moves and fades everything. Nothing changes when dt is 0. */
  update(dt: number): void;
  clear(): void;
}

export const createEmission = (): Emission => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 1, g: 1, b: 1, ground: 0, alpha: 1, size: 1 });

/** Per particle: age, life, start size, end size, peak alpha, drag, gravity, bounce, spin. */
const STATE = 9;

export const createParticles = (capacity: number): Particles => {
  const center = new Float32Array(capacity * 3);
  const velocity = new Float32Array(capacity * 3);
  const color = new Float32Array(capacity * 3);
  const data = new Float32Array(capacity * 4);
  const extra = new Float32Array(capacity * 2);
  const state = new Float32Array(capacity * STATE);
  let count = 0;
  let limit = capacity;
  let recycle = 0;

  const move = (from: number, to: number): void => {
    center.copyWithin(to * 3, from * 3, from * 3 + 3);
    velocity.copyWithin(to * 3, from * 3, from * 3 + 3);
    color.copyWithin(to * 3, from * 3, from * 3 + 3);
    data.copyWithin(to * 4, from * 4, from * 4 + 4);
    extra.copyWithin(to * 2, from * 2, from * 2 + 2);
    state.copyWithin(to * STATE, from * STATE, from * STATE + STATE);
  };

  return {
    capacity,
    get limit() {
      return limit;
    },
    set limit(v: number) {
      limit = Math.max(0, Math.min(capacity, Math.floor(v)));
      count = Math.min(count, limit);
    },
    get count() {
      return count;
    },
    center,
    velocity,
    color,
    data,
    extra,
    spawn: (kind, from, rng) => {
      if (limit === 0) return;
      let i = count;
      if (count < limit) count++;
      else i = recycle++ % limit;
      center[i * 3] = from.x;
      center[i * 3 + 1] = from.y;
      center[i * 3 + 2] = from.z;
      velocity[i * 3] = from.vx;
      velocity[i * 3 + 1] = from.vy;
      velocity[i * 3 + 2] = from.vz;
      color[i * 3] = from.r;
      color[i * 3 + 1] = from.g;
      color[i * 3 + 2] = from.b;
      const size = from.size * rng.range(0.75, 1.3);
      data[i * 4] = kind.size[0] * size;
      data[i * 4 + 1] = 0;
      data[i * 4 + 2] = rng.range(0, Math.PI * 2);
      data[i * 4 + 3] = rng.next();
      extra[i * 2] = from.ground;
      extra[i * 2 + 1] = kind.aspect;
      const s = i * STATE;
      state[s] = 0;
      state[s + 1] = rng.range(kind.life[0], kind.life[1]);
      state[s + 2] = kind.size[0] * size;
      state[s + 3] = kind.size[1] * size;
      state[s + 4] = kind.alpha * from.alpha;
      state[s + 5] = kind.drag;
      state[s + 6] = kind.gravity;
      state[s + 7] = kind.bounce;
      state[s + 8] = kind.spin * rng.range(-1, 1);
    },
    update: (dt) => {
      if (dt <= 0) return;
      for (let i = 0; i < count; i++) {
        const s = i * STATE;
        const age = (state[s] ?? 0) + dt;
        const life = state[s + 1] ?? 1;
        if (age >= life) {
          count--;
          if (i < count) {
            move(count, i);
            i--;
          }
          continue;
        }
        state[s] = age;
        const slow = Math.exp(-(state[s + 5] ?? 0) * dt);
        const p = i * 3;
        const vx = (velocity[p] ?? 0) * slow;
        let vy = (velocity[p + 1] ?? 0) * slow - (state[s + 6] ?? 0) * dt;
        const vz = (velocity[p + 2] ?? 0) * slow;
        velocity[p] = vx;
        velocity[p + 2] = vz;
        center[p] = (center[p] ?? 0) + vx * dt;
        center[p + 1] = (center[p + 1] ?? 0) + vy * dt;
        center[p + 2] = (center[p + 2] ?? 0) + vz * dt;
        const floor = extra[i * 2] ?? 0;
        if ((center[p + 1] ?? 0) < floor && vy < 0) {
          center[p + 1] = floor;
          vy = -vy * (state[s + 7] ?? 0);
          // Landed grit rolls to a stop.
          velocity[p] = vx * 0.5;
          velocity[p + 2] = vz * 0.5;
        }
        velocity[p + 1] = vy;
        const t = age / life;
        const grow = 1 - (1 - t) * (1 - t);
        data[i * 4] = (state[s + 2] ?? 0) + ((state[s + 3] ?? 0) - (state[s + 2] ?? 0)) * grow;
        data[i * 4 + 1] = (state[s + 4] ?? 0) * Math.min(1, t / 0.08) * (1 - t) ** 1.3;
        data[i * 4 + 2] = (data[i * 4 + 2] ?? 0) + (state[s + 8] ?? 0) * dt;
      }
    },
    clear: () => {
      count = 0;
      recycle = 0;
    },
  };
};
