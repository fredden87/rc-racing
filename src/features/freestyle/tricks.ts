import type { Competitor } from '@/features/race';
import { SETTLED } from '@/features/race';
import type { Track } from '@/features/tracks';
import type { Rng } from '@/shared';
import { clamp, copy3, dot, rotate, vec3 } from '@/shared';

export type TrickName = 'Big air' | 'Backflip' | 'Front flip' | 'Double backflip' | 'Double front flip' | 'Triple backflip' | 'Triple front flip';

/** One jump as the judges saw it. */
export type JumpNote =
  | {
      readonly kind: 'landed';
      readonly name: TrickName;
      /** Which ramp of the yard, counted from the start line. */
      readonly ramp: number;
      /** Seconds in the air. */
      readonly air: number;
      /** Level and straight on the wheels, without a bounce onto the shell. */
      readonly clean: boolean;
      /** How often this trick had already been shown on this ramp. */
      readonly shown: number;
      /** Tricks landed one after the other before this one. */
      readonly run: number;
      readonly points: number;
    }
  | { readonly kind: 'crashed'; readonly name: TrickName; readonly ramp: number; readonly air: number; readonly points: 0; /** On its wheels, but beside the track. */ readonly wide: boolean; /** Tricks in a row that end here. */ readonly run: number };

const NAMES: readonly [back: TrickName, front: TrickName][] = [
  ['Big air', 'Big air'],
  ['Backflip', 'Front flip'],
  ['Double backflip', 'Double front flip'],
  ['Triple backflip', 'Triple front flip'],
];
/** Points by turns, backwards and forwards. Forwards the car comes down nose first, so it pays more. */
const TURNS: readonly [back: number, front: number][] = [
  [0, 0],
  [100, 120],
  [320, 360],
  [640, 700],
];
/** Every second in the air beyond the first half pays this much. */
const AIR = 80;
const HOP = 0.5;
/** A jolt in the air, m/s within a step, is the shell on the ground. Whoever is not on the wheels this long after it has crashed. */
const JOLT = 0.35;
const TUMBLE = 0.45;
const CLEAN = 1.25;
/** What is left of a trick's worth when the judges have seen it on this ramp before. */
const SEEN: readonly number[] = [1, 0.6, 0.4, 0.25];
/** Every trick landed since the last crash is worth this much more, up to five. */
const RUN = 0.1;
const LONGEST_RUN = 5;

const worth = (turns: number, forwards: boolean, air: number, clean: boolean, shown: number, run: number): number => {
  const base = (TURNS[turns]?.[forwards ? 1 : 0] ?? 0) + Math.max(0, air - HOP) * AIR;
  return 5 * Math.round((base * (clean ? CLEAN : 1) * (SEEN[Math.min(shown, SEEN.length - 1)] ?? 0) * (1 + RUN * Math.min(run, LONGEST_RUN))) / 5);
};

/** What three judges write on their cards for a jump, 0 to 10. They agree on the points, but not on the last bit of taste. */
export const cardsFor = (note: JumpNote, rng: Rng): readonly number[] =>
  [0, 1, 2].map(() => (note.kind === 'crashed' ? rng.int(0, 2) : clamp(Math.round(2.6 + 6.4 * Math.sqrt(note.points / 330) + rng.range(-0.8, 0.8)), 2, 10)));

export interface Judge {
  readonly notes: readonly JumpNote[];
  readonly score: number;
  /** Tricks landed since the last crash. */
  readonly run: number;
  /** The jump going on: turns so far, backwards positive, how many of them would count if it came down now, and what it would be called. Null on the ground. */
  readonly flight: { readonly turns: number; readonly counted: number; readonly name: TrickName; readonly air: number } | null;
  /** After every step of the session. */
  step(dt: number): void;
}

/** Watches a car and marks its jumps. It only looks: what it sees never changes the drive. */
export const createJudge = (c: Competitor, track: Track): Judge => {
  const { car } = c;
  const notes: JumpNote[] = [];
  const shown = new Map<string, number>();
  const left = vec3();
  const LEFT = { x: 1, y: 0, z: 0 };
  let score = 0;
  let run = 0;
  let turn = 0;
  let air = 0;
  let ramp = 0;
  /** Seconds since the wheels touched, null while there is nothing to judge. */
  let down: number | null = null;
  let flying = false;
  let level = true;
  /** Seconds since the shell touched the ground, null as long as it has not. */
  let knocked: number | null = null;
  const before = vec3();
  const flight: { turns: number; counted: number; name: TrickName; air: number } = { turns: 0, counted: 0, name: 'Big air', air: 0 };

  const rampAt = (s: number): number => {
    let best = 0;
    let near = Infinity;
    track.jumps.forEach((j, i) => {
      const d = Math.abs(s - j.takeoff);
      const away = Math.min(d, track.center.length - d);
      if (away < near) {
        near = away;
        best = i;
      }
    });
    return best;
  };
  const whole = (): number => clamp(Math.floor(Math.abs(turn) / (Math.PI * 2) + 0.28), 0, 3);
  const name = (turns: number): TrickName => NAMES[turns]?.[turn > 0 ? 0 : 1] ?? 'Big air';
  const crash = (wide = false): void => {
    notes.push({ kind: 'crashed', name: name(whole()), ramp, air, points: 0, wide, run });
    run = 0;
    down = null;
    flying = false;
  };
  const land = (): void => {
    const turns = whole();
    const trick = name(turns);
    const key = `${trick} ${ramp}`;
    const seen = shown.get(key) ?? 0;
    const points = worth(turns, turn < 0, air, level, seen, run);
    down = null;
    if (points === 0) return;
    shown.set(key, seen + 1);
    notes.push({ kind: 'landed', name: trick, ramp, air, clean: level, shown: seen, run, points });
    score += points;
    run++;
  };

  return {
    notes,
    get score() {
      return score;
    },
    get run() {
      return run;
    },
    get flight() {
      if (!flying || car.airTime < 0.25) return null;
      flight.turns = turn / (Math.PI * 2);
      flight.counted = whole();
      flight.name = name(flight.counted);
      flight.air = car.airTime;
      return flight;
    },
    step: (dt) => {
      if (c.resetting > 0) {
        if (flying ? air > HOP : down !== null) crash();
        flying = false;
        down = null;
        return;
      }
      const up = car.airTime > 0;
      if (up && !flying && down === null) {
        flying = true;
        turn = 0;
        air = 0;
        knocked = null;
        ramp = rampAt(c.s);
      }
      const { x, y, z } = car.velocity;
      const jolt = Math.hypot(x - before.x, y - before.y + 9.81 * dt, z - before.z);
      copy3(before, car.velocity);
      if (flying) {
        if (up) {
          if (knocked !== null) {
            knocked += dt;
            if (knocked > TUMBLE && air > HOP) crash();
            return;
          }
          if (car.airTime > 0.1 && jolt > JOLT) knocked = 0;
          rotate(left, car.rotation, LEFT);
          turn -= dot(car.angularVelocity, left) * dt;
          air = car.airTime;
          return;
        }
        flying = false;
        if (air < HOP) return;
        down = 0;
        level = car.upright > 0.88 && knocked === null;
      }
      if (down === null) return;
      down += dt;
      if (car.upright < 0.7) level = false;
      if (down < SETTLED - 0.15) return;
      // On its side it is not down yet: a marshal or the wheels decide.
      if (car.upright < 0.6) return;
      if (c.offTrack) crash(true);
      else land();
    },
  };
};
