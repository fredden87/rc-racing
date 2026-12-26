import type { ContactKind, Vehicle } from '@/features/vehicle-dynamics';
import type { Vec3 } from '@/shared';
import { defineEvent, defineService } from '@/shared';
import type { MomentKind } from './moments';
import type { PhotoView } from './photo';

export interface Replay {
  /** True once the last session recorded enough to watch. Screen 'replay' plays it and returns to 'results'. */
  readonly available: boolean;
  /** True while the replay runs: the live cars are hidden behind it and must not be heard or throw dust. */
  readonly active?: boolean;
  /** Race seconds the playback advanced in the last frame. 0 while paused. */
  readonly dt?: number;
  /** How far the race clock has moved on since what is shown, in seconds. 0 while no replay runs. */
  readonly ago?: number;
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
/** Seconds between two pictures a photographer can choose from. */
export const FRAME = 0.05;

export type CameraChoice = 'auto' | 'stand' | 'trackside' | 'post' | 'flyby' | 'orbit' | 'onboard' | 'free';

export interface Highlight {
  readonly kind: MomentKind;
  /** Seconds into the recording. */
  readonly time: number;
  readonly driver: string;
}

/** The frame of a photograph as shares of the window: its height, its shape and where its middle is, from the top left. */
export interface PhotoFrame {
  readonly height: number;
  /** Width over height. */
  readonly shape: number;
  readonly x: number;
  readonly y: number;
}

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
  /** The car the viewer picked, null while the edit chooses. */
  readonly watched: string | null;
  /** The best moments, for marks on the time bar. */
  readonly highlights: readonly Highlight[];
  /** What is going on right now, if it is one of them. */
  readonly happening: Highlight | null;
  toggle(): void;
  seek(time: number): void;
  cycleSpeed(): void;
  nextCamera(): void;
  /** The next or previous car in the order of the race, with the edit's own choice in between. */
  nextCar(step: 1 | -1): void;
  /** Jumps to just before the next of the highlights. */
  nextMoment(): void;
  /** Takes the camera in hand and turns it round the car, radians. `zoom` scales the distance. */
  look(turn: number, tilt: number, zoom: number): void;
  /** Stops the replay and hands the camera to a photographer, or takes it back with null. `frame` is where the picture stands in the window. */
  photograph(view: PhotoView | null, frame?: PhotoFrame): void;
  /** Winds on or back to a moment close by, with the dust in the air that hangs there then. */
  wind(seconds: number): void;
  /** Takes the photograph and downloads it. Resolves to whether that worked. */
  take(): Promise<boolean>;
}
