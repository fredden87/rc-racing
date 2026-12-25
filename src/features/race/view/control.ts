import type { Registry } from '@/shared';
import { defineEvent, defineService } from '@/shared';
import type { Stage } from '@/shared/render';
import type { Session, SessionConfig } from '../types';

export interface LayerFrame {
  /** Rendered time since the last frame, 0 while paused. */
  readonly dt: number;
  /** Interpolation factor for `vehicle.readPose`. */
  readonly alpha: number;
}

/** What a slice shows, plays or records while a session runs. */
export interface SessionLayer {
  update(frame: LayerFrame): void;
  /** Runs after every fixed physics step, for recorders and the person on marshal duty. Changes the session through its own methods only. */
  afterStep?(dt: number): void;
  dispose(): void;
}

export interface SessionLayerFactory {
  readonly id: string;
  /** Low numbers update first. World 0, camera 10, effects 20, audio 30, HUD 40. */
  readonly order: number;
  /** Return null to sit this session out. */
  create(session: Session, stage: Stage): SessionLayer | null;
}

export interface RaceControl {
  readonly session: Session | null;
  readonly paused: boolean;
  start(config: SessionConfig): Session;
  /** Same configuration again. */
  restart(): void;
  stop(): void;
  /** At once, without a count. */
  setPaused(paused: boolean): void;
  /** Goes on after a pause: with a short count when the player's car is on the move. Still paused while it runs. */
  resume(): void;
  /** The count after a pause is running. */
  readonly resuming: boolean;
  /** What the pause key does: pause, go on, or stop the count again. */
  togglePause(): void;
  /** Speed of the session clock, 1 = real time. The replay slows and stops it. */
  setTimeScale(scale: number): void;
}

export const RaceControlService = defineService<RaceControl>('race.control');
export const SessionLayers = defineService<Registry<SessionLayerFactory>>('race.layers');
export const SessionStarted = defineEvent<{ session: Session }>('race.started');
/** Also when the count after a pause begins or is broken off. */
export const PauseChanged = defineEvent<{ paused: boolean }>('race.paused');
export const ResumeTick = defineEvent<{ seconds: number }>('race.resume');
