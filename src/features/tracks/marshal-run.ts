const REACTION = 0.45;
/** From the marshal's hips to the car: arms' length, with the front boot clear of it. */
const REACH = 0.74;
/** Kneeling at the car just before and after it is set down. */
const SET_DOWN = 0.3;
const TOP_SPEED = 8;
const JOG = 3.2;
/** Metres covered by one full cycle of both legs. */
const STRIDE = 2.1;

export interface MarshalRun {
  readonly x: number;
  readonly z: number;
  /** Direction faced, or null at the post, where whoever draws the marshal decides. */
  readonly yaw: number | null;
  readonly pose: 'stand' | 'run' | 'kneel';
  /** Position in the running cycle, 0 to 1. */
  readonly phase: number;
  /** Called to a car that will be back on the track in `seconds`. */
  call(seconds: number): void;
  /** Back at the post at once, for jumps in a replay. */
  recall(): void;
  /** Moves on; the target is where the car lies now. */
  update(dt: number, targetX: number, targetZ: number): void;
}

/** Where one turn marshal is: at the post, on the way to a car, setting it down, or jogging back. */
export const createMarshalRun = (postX: number, postZ: number): MarshalRun => {
  let left = -Infinity;
  let waited = 0;
  const state = {
    x: postX,
    z: postZ,
    yaw: null as number | null,
    pose: 'stand' as MarshalRun['pose'],
    phase: 0,
    call: (seconds: number): void => {
      left = seconds;
      waited = 0;
    },
    recall: (): void => {
      left = -Infinity;
      state.x = postX;
      state.z = postZ;
      state.yaw = null;
      state.pose = 'stand';
      state.phase = 0;
    },
    update: (dt: number, targetX: number, targetZ: number): void => {
      if (left === -Infinity) return;
      left -= dt;
      waited += dt;
      const coming = left > -SET_DOWN;
      const dx = (coming ? targetX : postX) - state.x;
      const dz = (coming ? targetZ : postZ) - state.z;
      const away = Math.hypot(dx, dz);
      const rest = away - (coming ? REACH : 0);
      // Once the car is back on the track the marshal stays down for a moment where it lay.
      if (coming && left <= 0) {
        state.pose = 'kneel';
        return;
      }
      if (away > 0.02) state.yaw = Math.atan2(dx, dz);
      if (coming && waited < REACTION) {
        state.pose = 'stand';
        return;
      }
      if (rest < 0.03) {
        state.pose = coming ? 'kneel' : 'stand';
        if (!coming) {
          state.yaw = null;
          left = -Infinity;
        }
        return;
      }
      // In time to pick the car up before it has to be back.
      const speed = coming ? Math.min(TOP_SPEED, Math.max(JOG, rest / Math.max(0.1, left - SET_DOWN))) : JOG;
      const step = Math.min(rest, speed * dt);
      state.x += (dx / away) * step;
      state.z += (dz / away) * step;
      state.phase = (state.phase + step / STRIDE) % 1;
      state.pose = 'run';
    },
  };
  return state;
};
