import type { Rng } from '@/shared';
import type { Track } from '@/features/tracks';
import type { VehicleBody } from '@/features/vehicle-dynamics';

export type Difficulty = 'easy' | 'medium' | 'hard';

/** A way of driving somebody is known for: closes the door, dives in late, makes no mistakes, makes many, or is first away from the line. */
export type Habit = 'wall' | 'diver' | 'steady' | 'wild' | 'starter';

/** What a driver can see of another car. */
export interface Rival {
  readonly car: VehicleBody;
  /** Distance along the centre line and offset from it. */
  readonly s: number;
  readonly offset: number;
  /** Whom it races for. Without a team it is everybody for themselves. */
  readonly team?: number;
}

export interface AiOptions {
  readonly track: Track;
  readonly car: VehicleBody;
  readonly difficulty: Difficulty;
  /** 0..1 differences between drivers of one field. */
  readonly skill: number;
  /** Where that puts the driver in this field, from 0 for the weakest to 1 for the best. */
  readonly standing: number;
  readonly rng: Rng;
  readonly habit?: Habit;
  /** Pit box index. */
  readonly box: number;
  /** Cars that leave one by one each race their own clock, so nobody fights. False for a handicap, where they race each other. */
  readonly ownClock?: boolean;
  /** Somebody with a transmitter in hand for the first time: hardly a lap goes by without a mistake. */
  readonly novice?: boolean;
  /** All other cars. */
  readonly rivals: readonly Rival[];
}

/** Facts about the driver's own race, refreshed by the race before each update. */
export interface AiSituation {
  s: number;
  offset: number;
  /** Metres still to race, Infinity in practice. */
  remaining: number;
  /** Being serviced, waiting on the grid or in the hands of a marshal. */
  held: boolean;
  /** So much is bent that a stop pays. */
  broken: boolean;
}

export interface AiDriver {
  /** Writes steer, throttle and brake into the car's input. */
  update(dt: number, now: AiSituation): void;
  /** Finds the limits anew, after the grip of the car's tyres has changed. */
  feelGrip(): void;
  /** True when it has given up freeing itself and wants to be put back on the track. */
  readonly wantsReset: boolean;
  /** True while it is on its way to its pit box. */
  readonly pitting: boolean;
}
