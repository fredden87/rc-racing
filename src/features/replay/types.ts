import type { ContactKind, Vehicle } from '@/features/vehicle-dynamics';
import type { Vec3 } from '@/shared';
import { defineEvent, defineService } from '@/shared';

export interface Replay {
  /** True once the last session recorded enough to watch. Screen 'replay' plays it and returns to 'results'. */
  readonly available: boolean;
  /** True while the replay runs: the live cars are hidden behind it and must not be heard or throw dust. */
  readonly active?: boolean;
  /** Race seconds the playback advanced in the last frame. 0 while paused. */
  readonly dt?: number;
  /** Changes when playback jumps (start, seek): whatever remembers the past has to forget it. */
  readonly revision?: number;
  /** Speed of the playback now, 1 = real time. Below 1 in slow motion. */
  readonly rate?: number;
  /** The cars as the replay shows them, one per competitor, while active. */
  readonly cars?: readonly Vehicle[];
}
export const ReplayService = defineService<Replay>('replay');

/** A recorded hit, played again as the playback passes it. */
export const ReplayContact = defineEvent<{ index: number; kind: ContactKind; speed: number; point: Readonly<Vec3> }>('replay.contact');

/** Seconds a press of left or right jumps. */
export const SEEK = 5;

export type CameraChoice = 'auto' | 'stand' | 'trackside' | 'post' | 'flyby' | 'orbit' | 'free';

/** What the replay screen reads and controls. */
export interface ReplayDeck {
  readonly time: number;
  readonly duration: number;
  readonly playing: boolean;
  readonly speed: number;
  readonly camera: CameraChoice;
  /** For example 'Marshal post 3'. */
  readonly cameraLabel: string;
  /** Driver of the car on screen. */
  readonly driver: string;
  readonly slow: boolean;
  toggle(): void;
  seek(time: number): void;
  cycleSpeed(): void;
  nextCamera(): void;
  /** Takes the camera in hand and turns it round the car, radians. `zoom` scales the distance. */
  look(turn: number, tilt: number, zoom: number): void;
  /** Downloads the picture as it is now, without the bars. */
  save(): void;
}
