import { surfaceAt } from '@/features/surfaces';
import type { LinePoint, Track } from '@/features/tracks';
import type { VehicleBody } from '@/features/vehicle-dynamics';
import type { JumpPlan } from './jumps';
import type { Style } from './tuning';

const GRAVITY = 9.81;
const SPACING = 0.25;
/** Speed given up over rollers per 1/m of bend in the line. */
const ROLLER_BEND = 3;
/** Metres before a jump or rollers in which nobody forces a pass any more. */
const HOLD_BACK = 3;

/** The speed one driver plans to carry at every point of the lap in one car. */
export interface SpeedProfile {
  at(s: number): number;
  /** False from shortly before a jump or a set of rollers until the car is down again: no place to push. */
  safe(s: number): boolean;
  /** Takes more care over the stretch leading up to `s`, after something went wrong there. */
  ease(s: number, factor: number): void;
  /** Brakes earlier and softer on the way to `s`, after the car broke away under braking there. */
  brakeEarlier(s: number): void;
  /** Reads the grip of the tyres again: it changes on a drying track. */
  feelGrip(): void;
}

/**
 * Cornering limits from the racing line's curvature, the surface, the tyre and downforce, then a
 * backward pass for what the brakes can do and a forward pass for what the drive can do.
 * `pace` below 1 slows all of it but doubles, which even a newcomer has to clear.
 */
export const createSpeedProfile = (track: Track, car: VehicleBody, style: Style, skill: number, jumps: readonly JumpPlan[], pace = 1): SpeedProfile => {
  const { center, racing } = track;
  const length = center.length;
  const n = Math.max(16, Math.round(length / SPACING));
  const step = length / n;
  const params = car.params;
  const mass = params.mass + car.powertrain.fuelMass();
  const share = style.grip + style.gripSkill * skill;
  const radius = params.wheelRadiusRear;
  const rollLimit = (0.72 * GRAVITY * (params.trackRear / 2)) / params.cgHeight;
  const downforce = params.aero.downforce / mass;

  const corner = new Float64Array(n);
  const bend = new Float64Array(n);
  const grip = new Float64Array(n);
  const brake = new Float64Array(n);
  const drive = new Float64Array(n);
  const caution = new Float64Array(n).fill(1);
  /** The same for the brakes: how much of the planned effort the car has proved to take. */
  const gentle = new Float64Array(n).fill(1);
  const speed = new Float64Array(n);
  const risky = new Uint8Array(n);
  const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  const height = (s: number): number => center.at(s, p).y;

  const ground = new Uint8Array(n);
  const slope = new Float64Array(n);
  /** What a banked bend holds by itself, m/s2: gravity pulls the car into it. */
  const held = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const s = i * step;
    center.at(s, p);
    ground[i] = p.surface;
    let curve = 0;
    for (let k = -2; k <= 2; k++) curve += Math.abs(racing.curvatureAt(s + k * 0.2));
    bend[i] = Math.max(1e-4, curve / 5);
    held[i] = GRAVITY * track.bankAt(s);
    slope[i] = Math.max(-0.18, Math.min(0.18, (height(s + 1) - height(s - 1)) / 2));
  }

  /** What the tyres hold at every point, as if the road were flat. */
  const readGrip = (): void => {
    for (let i = 0; i < n; i++) {
      const surface = surfaceAt(ground[i] ?? 0);
      // Loose ground needs a bigger slip angle to give its best, which costs speed.
      const loose = surface.peakSlip > 0.2 ? 0.93 : 1;
      const mu = surface.grip * (params.tires.table[ground[i] ?? 0] ?? 1) * Math.min(params.tires.front, params.tires.rear);
      const curve = bend[i] ?? 0;
      grip[i] = mu * share * loose;
      // v^2 * curve = grip * (g + downforce * v^2) + held
      const spare = curve - (grip[i] ?? 0) * downforce;
      const slide = spare > 1e-4 ? ((grip[i] ?? 0) * GRAVITY + (held[i] ?? 0)) / spare : style.top ** 2;
      corner[i] = Math.sqrt(Math.min(slide, (rollLimit + (held[i] ?? 0)) / curve, style.top ** 2));

      const stop = style.braking * Math.min(params.brakes.torque / (radius * mass), mu * GRAVITY);
      brake[i] = Math.max(1.5, stop + GRAVITY * (slope[i] ?? 0) * 0.8);
      drive[i] = mu * GRAVITY * (params.drive.front > 0 ? 0.9 : 0.7);
    }
  };

  // Over rollers the wheels skim from crest to crest and only touch part of the time.
  const REACH = 0.3;
  const crest = Float64Array.from({ length: n }, (_, i) => {
    const s = i * step;
    return Math.max(0, 2 * height(s) - height(s + REACH) - height(s - REACH)) / (REACH * REACH);
  });
  const index = (s: number): number => {
    const i = Math.round(s / step) % n;
    return i < 0 ? i + n : i;
  };
  // The lip of a double is a crest too, but one to be flown over: `jumps.ts` says how fast.
  const flown = new Uint8Array(n);
  for (const j of jumps) if (j.min > 0) for (let d = -j.run - 0.7; d <= j.flight + 0.7; d += step) flown[index(j.lip + d)] = 1;
  const near = Math.ceil(0.7 / step);
  /** What bumps and jumps leave of it. */
  const readBumps = (): void => {
    for (let i = 0; i < n; i++) {
      let sharp = 0;
      for (let k = -near; k <= near; k++) sharp = Math.max(sharp, crest[(i + k + n) % n] ?? 0);
      // Contact is lost above the speed at which the crest falls away faster than gravity pulls.
      const contact = Math.max(0.35, Math.min(1, 1.25 - 0.6 * sharp));
      brake[i] = (brake[i] ?? 0) * contact;
      grip[i] = (grip[i] ?? 0) * (0.5 + 0.5 * contact);
      if (flown[i] === 0) corner[i] = (corner[i] ?? 0) * Math.sqrt(0.5 + 0.5 * contact);
      // Hit too fast, the first roller throws the car onto the face of the last one.
      // Skimming the crests it cannot steer either: where the line bends over them it has to go slower.
      if (sharp > 0.7 && flown[i] === 0) {
        corner[i] = Math.min(corner[i] ?? 0, (style.rollers * Math.sqrt(GRAVITY / sharp)) / (1 + ROLLER_BEND * (bend[i] ?? 0)));
        for (let d = 0; d <= HOLD_BACK; d += step) risky[(i - Math.round(d / step) + n) % n] = 1;
      }
    }

    // Brakes do nothing in the air: slowing for what follows a jump has to happen before it.
    for (const j of jumps) for (let d = 0; d <= j.flight; d += step) brake[index(j.lip + d)] = 0.8;
  };
  for (const j of jumps) for (let d = -HOLD_BACK; d <= j.flight; d += step) risky[index(j.lip + d)] = 1;

  const build = (): void => {
    for (let i = 0; i < n; i++) speed[i] = (corner[i] ?? 0) * (caution[i] ?? 1) * pace;
    for (const j of jumps) {
      const from = j.lip - j.run - 0.3;
      for (let d = 0; d <= j.run + 0.3; d += step) {
        const i = index(from + d);
        let v = Math.min(speed[i] ?? 0, j.max);
        // A double has to be cleared: never plan less than that where the corners allow it.
        if (j.min > 0 && (corner[i] ?? 0) >= j.min * 1.08) v = Math.max(v, Math.min(j.min * 1.1, j.max));
        speed[i] = v;
      }
      // Nothing is gained in the air, and who looks ahead to a higher speed there squeezes the trigger on the ramp and flies too far.
      for (let d = 0; d <= j.flight; d += step) speed[index(j.lip + d)] = Math.min(speed[index(j.lip + d)] ?? 0, j.max);
    }
    // Twice round, so the start of the lap knows about the corner before it.
    for (let k = 2 * n - 1; k >= 0; k--) {
      const i = k % n;
      const next = speed[(k + 1) % n] ?? 0;
      const lateral = Math.min(1, Math.max(0, next * next * (bend[i] ?? 0) - (held[i] ?? 0)) / ((grip[i] ?? 1) * (GRAVITY + downforce * next * next)));
      const slow = (brake[i] ?? 1) * (gentle[i] ?? 1) * Math.sqrt(Math.max(0.2, 1 - lateral * lateral));
      speed[i] = Math.min(speed[i] ?? 0, Math.sqrt(next * next + 2 * slow * step));
    }
    for (let k = 0; k < 2 * n; k++) {
      const i = k % n;
      const before = speed[(i + n - 1) % n] ?? 0;
      speed[i] = Math.min(speed[i] ?? 0, Math.sqrt(before * before + 2 * (drive[i] ?? 1) * step));
    }
  };
  const feelGrip = (): void => {
    readGrip();
    readBumps();
    build();
  };
  feelGrip();

  return {
    feelGrip,
    at: (s) => {
      let u = (s / step) % n;
      if (u < 0) u += n;
      const i = Math.floor(u);
      const a = speed[i % n] ?? 0;
      return a + ((speed[(i + 1) % n] ?? 0) - a) * (u - i);
    },
    safe: (s) => risky[index(s)] === 0,
    brakeEarlier: (s) => {
      for (let d = -9; d <= 0.6; d += step) {
        const i = index(s + d);
        gentle[i] = Math.max(0.55, (gentle[i] ?? 1) * 0.85);
      }
      build();
    },
    ease: (s, factor) => {
      for (let d = -5; d <= 0.6; d += step) {
        const i = index(s + d);
        caution[i] = Math.max(0.62, (caution[i] ?? 1) * factor);
      }
      build();
    },
  };
};
