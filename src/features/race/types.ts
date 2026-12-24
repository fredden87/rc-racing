import type { CarLook, CarSetup, CarSpec } from '@/features/cars';
import type { Difficulty } from '@/features/ai-drivers';
import type { PitStatus } from '@/features/pit-stop';
import type { PowerType } from '@/features/powertrain';
import type { TimeOfDay, Track } from '@/features/tracks';
import type { Assists, ContactKind, VehicleBody } from '@/features/vehicle-dynamics';
import type { Vec3 } from '@/shared';
import { defineEvent } from '@/shared';

export type RaceMode = 'quick' | 'championship' | 'trial' | 'practice' | 'tutorial';

export interface EntryConfig {
  readonly name: string;
  readonly driver: 'player' | 'ai';
  readonly carId: string;
  readonly power: PowerType;
  readonly setup: CarSetup;
  readonly look: CarLook;
  /** 0..1 within the difficulty. Ignored for the player. */
  readonly skill: number;
}

export interface SessionConfig {
  readonly mode: RaceMode;
  readonly trackId: string;
  readonly time: TimeOfDay;
  /** 0 = no lap limit (time trial, practice, tutorial). */
  readonly laps: number;
  readonly difficulty: Difficulty;
  readonly seed: number;
  readonly assists: Readonly<Assists>;
  /** At most 6, in grid order. */
  readonly entries: readonly EntryConfig[];
}

/** One car in a session with everything the rules know about it. Updated in place. */
export interface Competitor {
  readonly index: number;
  readonly entry: EntryConfig;
  readonly spec: CarSpec;
  readonly car: VehicleBody;
  /** Position along and across the centre line. */
  s: number;
  offset: number;
  /** Completed laps. */
  lap: number;
  /** Time in the current lap, null before the start line is first crossed. */
  lapTime: number | null;
  lastLap: number | null;
  bestLap: number | null;
  readonly lapTimes: number[];
  /** Metres raced through valid gates. Orders the field. */
  progress: number;
  /** 1 = leading. */
  place: number;
  finished: boolean;
  finishTime: number | null;
  wrongWay: boolean;
  /** Drove past a gate without passing it: laps stop counting until it returns there. */
  missedGate: boolean;
  offTrack: boolean;
  /** Seconds until the car is put back, 0 when not resetting. */
  resetting: number;
  resets: number;
  readonly pit: PitStatus;
}

export type SessionPhase = 'grid' | 'countdown' | 'racing' | 'finished';

export interface ResultRow {
  readonly index: number;
  readonly name: string;
  readonly isPlayer: boolean;
  readonly place: number;
  /** Null when it did not complete the distance. */
  readonly time: number | null;
  readonly laps: number;
  readonly bestLap: number | null;
  readonly stops: number;
}

export interface Session {
  readonly config: SessionConfig;
  readonly track: Track;
  readonly competitors: readonly Competitor[];
  /** Null when only AI cars race. */
  readonly player: Competitor | null;
  readonly phase: SessionPhase;
  /** Seconds to the start signal, 0 once racing. */
  readonly countdown: number;
  /** Race clock in seconds since the start signal. */
  readonly time: number;
  step(dt: number): void;
  /** Puts a car back on the track after a short wait. */
  requestReset(index: number): void;
  /** Current order, or the final one once finished. */
  results(): ResultRow[];
}

/** Everything that happens in a session. `index` is the competitor's. */
export const CountdownTick = defineEvent<{ session: Session; seconds: number }>('race.countdown');
export const LapCompleted = defineEvent<{ session: Session; index: number; lap: number; time: number; best: boolean }>('race.lap');
export const GatePassed = defineEvent<{ session: Session; index: number; gate: number }>('race.gate');
export const CarContact = defineEvent<{ session: Session; index: number; kind: ContactKind; speed: number; point: Readonly<Vec3> }>('race.contact');
export const CarReset = defineEvent<{ session: Session; index: number }>('race.reset');
export const PitService = defineEvent<{ session: Session; index: number; state: 'start' | 'done' }>('race.pit');
export const CarFinished = defineEvent<{ session: Session; index: number; place: number }>('race.carFinished');
export const SessionFinished = defineEvent<{ session: Session; results: readonly ResultRow[] }>('race.finished');
