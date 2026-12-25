import { clamp, clamp01, wrap } from '@/shared';
import type { LinePoint, Track } from '@/features/tracks';
import type { Vehicle } from '@/features/vehicle-dynamics';

/** The help begins this many seconds before the lip, and is there in full from this far on, m. */
const AHEAD = 0.6;
const FULL = 1.6;
/** Aims at the ground this far behind the crest where cars come down, and this far ahead of a car among rollers. */
const BEYOND = 1.5;
const HOP = 3;
/** Share of the half width a car may keep to its own side of the middle. */
const OWN_LINE = 0.4;
/** Course errors up to here are the driver's business, rad; from the second on they get all the help there is. */
const FINE = 0.03;
const ASTRAY = 0.12;
/** The most of the wheel the help takes: whoever insists still gets a say. */
const FIRM = 0.85;

export interface RunUp {
  /** What the wheel does, given what the driver asks for. `s` and `offset` say where the car is on the track. */
  steer(car: Vehicle, s: number, offset: number, asked: number): number;
}

/**
 * A car flies on the way it left the lip, and nobody can steer it in the air. So the steering help lines it up
 * on the last metres before a jump, and between the crests of rollers: no more than it takes to come down on the track.
 */
export const createRunUp = (track: Track): RunUp => {
  const { center, jumps, rollers } = track;
  const { length } = center;
  const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  return {
    steer: (car, s, offset, asked) => {
      const help = Math.min(1, car.assists.steering * 2);
      const { x: vx, z: vz } = car.velocity;
      const speed = Math.hypot(vx, vz);
      if (help === 0 || speed < 2.5 || car.airTime > 0) return asked;
      const from = FULL + speed * AHEAD;
      let left = Infinity;
      let aim = 0;
      for (const jump of jumps) {
        const d = wrap(jump.takeoff - s, length);
        if (d > from || d > left) continue;
        left = d;
        aim = jump.landing + BEYOND;
      }
      for (const row of rollers) {
        const d = wrap(s - row.from, length) < wrap(row.to - row.from, length) ? 0 : wrap(row.from - s, length);
        if (d > from || d > left) continue;
        left = d;
        aim = s + d + HOP;
      }
      if (left > from) return asked;
      center.at(wrap(aim, length), p);
      const side = clamp(offset, -p.half * OWN_LINE, p.half * OWN_LINE);
      const dx = p.x + p.tz * side - car.position.x;
      const dz = p.z - p.tx * side - car.position.z;
      // Positive is right of the course, as on the wheel.
      const astray = Math.atan2(dz * vx - dx * vz, dx * vx + dz * vz);
      // Turned round, or fetching a car from beside the track: not a run-up.
      if (Math.abs(astray) > 1.2) return asked;
      const right = clamp((astray + car.angularVelocity.y * 0.1) * 5, -1, 1);
      const share = FIRM * help * clamp01((from - left) / (from - FULL)) * clamp01((Math.abs(astray) - FINE) / (ASTRAY - FINE));
      return asked + (right - asked) * share;
    },
  };
};
