import { clamp01, wrap } from '@/shared';
import type { LinePoint, Projection, Track } from '@/features/tracks';
import type { VehicleBody } from '@/features/vehicle-dynamics';
import type { DriftLap } from './types';

// What the judges of a drift night give for a lap. Rules in docs/RC-RACING.md: so much for the line, the angle and the style. Whoever chases another car
// gets for staying close what a leader gets for the line.

/** What a perfect lap gets for each. */
export const DRIFT_POINTS = { line: 50, angle: 30, style: 20 } as const;
/** A nose this close to a clipping point gets all of it, and none from the second on, m. */
const CLIP_NEAR = 0.35;
const CLIP_FAR = 1.5;
/** The same for the tail and the edge of a zone. */
const ZONE_NEAR = 0.65;
const ZONE_FAR = 2.2;
/** Less than this across the course is no drift, and from the second on it is all that anybody asks for, rad. */
export const DRIFTING = 0.2;
const FULL_ANGLE = 0.6;
/** Further round than this is a spin, rad. */
const SPUN = 1.75;
/** A bend, 1/m. */
const BEND = 0.1;
/** A drift that ends in the middle of a bend, and a knock against the edge, cost this much of the style. */
const STRAIGHTENED = 0.2;
const TOUCHED = 0.25;
/** For so long the car may catch itself before the judges call it straight, and so long two knocks are one, s. */
const PATIENCE = 0.25;
const ONE_KNOCK = 0.6;
/** Between the middles of two cars: as close as anybody dares, and too far off to be a chase, m. */
const NEAR = 0.95;
const FAR = 3.6;
/** This far ahead of the leader a chaser has passed it, m. */
const PASSED = 0.3;

const { atan2, hypot, max, min } = Math;

/** Watches a car round the course. */
export const createDriftJudge = (track: Track) => {
  const { center } = track;
  const marks = track.marks ?? [];
  const { length } = center;
  /** Metres from the start line to a place on the course. */
  const fromLine = (s: number): number => wrap(s - track.startS, length);
  const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  const at: Projection = { s: 0, offset: 0, distance: 0 };
  const posts = marks.map((m) => {
    center.at(m.from, p);
    return { x: p.x + p.tz * m.out * m.side, z: p.z - p.tx * m.out * m.side };
  });
  // The lap being driven.
  let scores: (number | null)[] = marks.map(() => null);
  let nearest = marks.map(() => Infinity);
  let filled = marks.map(() => 0);
  let [bends, held, style, straight, knocked, on] = [0, 0, 1, 0, 0, false];
  let spoiled: DriftLap['spoiled'] = null;
  let across = 0;
  // How long and how close a chaser was behind the leader, m.
  let [chased, close] = [0, 0];

  const fresh = (): void => {
    scores = marks.map(() => null);
    nearest = marks.map(() => Infinity);
    filled = marks.map(() => 0);
    [bends, held, style, straight, on] = [0, 0, 1, 0, false];
    [chased, close] = [0, 0];
    spoiled = null;
  };

  return {
    get scores(): readonly (number | null)[] {
      return scores;
    },
    get spoiled() {
      return spoiled;
    },
    get across() {
      return across;
    },
    spoil: (why: 'spin' | 'hand'): void => {
      spoiled ??= why;
    },
    knock: (speed: number): void => {
      if (speed > 0.5 && knocked <= 0) style = max(0, style - TOUCHED);
      if (speed > 0.5) knocked = ONE_KNOCK;
    },
    fresh,
    /** For a chaser: how far away the leader is and by how much it is ahead, over the metres driven in this step. Tells how close that is, 0..1. */
    chase: (apart: number, ahead: number, metres: number): number => {
      const near = ahead < -PASSED ? 0 : clamp01((FAR - apart) / (FAR - NEAR));
      chased += metres;
      close += near * metres;
      return near;
    },
    /** `s` is where the car is, `round` how far it has come on this lap and `ahead` since the step before. Tells which mark is settled in this step, -1 for none. */
    watch: (car: VehicleBody, s: number, round: number, ahead: number, dt: number): number => {
      const { velocity: v, position, yaw } = car;
      const [sn, cs] = [Math.sin(yaw), Math.cos(yaw)];
      const forwards = v.x * sn + v.z * cs;
      // Positive with the nose to the right of the way the car goes.
      across = hypot(v.x, v.z) > 0.6 ? atan2(v.x * cs - v.z * sn, forwards) : 0;
      const angle = Math.abs(across);
      if (angle > SPUN) spoiled ??= 'spin';
      knocked -= dt;
      const drifting = angle > DRIFTING;
      center.at(s, p);
      if (Math.abs(p.curvature) > BEND) {
        bends += max(0, ahead);
        held += max(0, ahead) * clamp01((angle - DRIFTING / 2) / (FULL_ANGLE - DRIFTING / 2));
        // Between two bends the car has to pass through straight: only a drift that dies on the way round is a fault.
        straight = drifting || across * -p.curvature < 0 ? 0 : straight + dt;
        if (on && straight > PATIENCE) {
          style = max(0, style - STRAIGHTENED);
          on = false;
        }
        if (drifting && across * -p.curvature > 0) on = true;
      } else on = false;
      const { halfLength } = car.params.hull;
      let settled = -1;
      marks.forEach((m, i) => {
        if (scores[i] !== null) return;
        const post = posts[i];
        if (!post) return;
        if (m.kind === 'clip') {
          if (drifting) nearest[i] = min(nearest[i] ?? Infinity, hypot(position.x + sn * halfLength - post.x, position.z + cs * halfLength - post.z));
          if (round < fromLine(m.from) + 1) return;
          scores[i] = clamp01((CLIP_FAR - (nearest[i] ?? Infinity)) / (CLIP_FAR - CLIP_NEAR));
        } else {
          const long = wrap(m.to - m.from, length);
          const into = round - fromLine(m.from);
          if (into < 0) return;
          if (into <= long) {
            center.project(position.x - sn * halfLength, position.z - cs * halfLength, at, s);
            if (drifting) filled[i] = (filled[i] ?? 0) + (max(0, ahead) / long) * clamp01((ZONE_FAR - (m.out - at.offset * m.side)) / (ZONE_FAR - ZONE_NEAR));
            return;
          }
          scores[i] = clamp01(filled[i] ?? 0);
        }
        settled = i;
      });
      return settled;
    },
    /** `chaser` is judged on staying close, not on the marks. With the leader gone from the first metre there was nobody to stay with. */
    result: (chaser = false): DriftLap => {
      const given = scores.map((x) => x ?? 0);
      const line = given.reduce((sum, x) => sum + x, 0) / max(1, given.length);
      const angle = bends > 0 ? held / bends : 0;
      const near = chaser ? (chased > 0 ? close / chased : 1) : null;
      // Nobody has style who does not drift.
      const flair = style * min(1, angle * 2);
      const points = spoiled ? 0 : Math.round((near ?? line) * DRIFT_POINTS.line + angle * DRIFT_POINTS.angle + flair * DRIFT_POINTS.style);
      return { marks: given, line, angle, style: flair, near, points, spoiled };
    },
  };
};

export type DriftJudge = ReturnType<typeof createDriftJudge>;
