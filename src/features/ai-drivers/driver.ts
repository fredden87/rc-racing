import { clamp, clamp01, wrapAngle } from '@/shared';
import { surfaceAt } from '@/features/surfaces';
import type { LinePoint } from '@/features/tracks';
import type { AiDriver, AiOptions } from './types';

/** Follows the racing line with the same controls the player has. */
export const createAiDriver = ({ track, car, difficulty, skill }: AiOptions): AiDriver => {
  const pace = { easy: 0.74, medium: 0.86, hard: 0.96 }[difficulty] + skill * 0.05;
  const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  let stuck = 0;
  const speedFor = (s: number): number => {
    track.center.at(s, p);
    const mu = surfaceAt(p.surface).grip * (car.params.tires.table[p.surface] ?? 1) * 0.8;
    return pace * Math.sqrt((mu * 9.81) / Math.max(0.02, Math.abs(track.racing.curvatureAt(s))));
  };
  return {
    get wantsReset() {
      return stuck > 2.5;
    },
    pitting: false,
    update: (dt, now) => {
      const v = Math.max(0, car.forwardSpeed);
      const look = 0.55 + v * 0.16;
      track.center.at(now.s + look, p);
      const off = track.racing.offsetAt(now.s + look);
      const dx = p.x + p.tz * off - car.position.x;
      const dz = p.z - p.tx * off - car.position.z;
      const error = wrapAngle(Math.atan2(dx, dz) - car.yaw);
      car.input.steer = clamp(-error * 2.6, -1, 1);
      let target = 30;
      for (let d = 0; d < 12; d += 0.6) target = Math.min(target, Math.sqrt(speedFor(now.s + d) ** 2 + 2 * 5.5 * d));
      const gap = target - v;
      car.input.throttle = now.held ? 0 : clamp01(gap * 0.5 + 0.12);
      car.input.brake = gap < -0.4 ? clamp01(-gap * 0.4) : 0;
      stuck = !now.held && (v < 0.4 || car.upright < 0.3) ? stuck + dt : 0;
    },
  };
};
