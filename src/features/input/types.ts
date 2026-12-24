import { defineEvent, defineService } from '@/shared';

/** Buttons that do something once per press. */
export type Action = 'reset' | 'pause' | 'camera';
/** Everything that can be bound to a key. */
export type Control = Action | 'left' | 'right' | 'throttle' | 'brake' | 'lookBack';

/** What the player is holding. */
export type Device = 'keys' | 'pad' | 'touch';

export interface PlayerInput {
  /** -1 left .. +1 right, ramped for keys, direct for sticks. */
  readonly steer: number;
  readonly throttle: number;
  readonly brake: number;
  /** Advances the key ramps. The race calls it once per physics step, before reading the values. */
  step(dt: number): void;
  readonly lookingBack: boolean;
  /** KeyboardEvent.code values per control. */
  readonly bindings: Readonly<Record<Control, readonly string[]>>;
  /** Replaces the first key of a control. A control that loses its only key gets the replaced one. */
  bind(control: Control, code: string): void;
  resetBindings(): void;
  /** On-screen controls write here; null hands control back to keys and gamepad. */
  setTouch(value: { steer: number; throttle: number; brake: number } | null): void;
  press(action: Action): void;
  /** Shakes the gamepad for a moment if it is the device in use, strengths 0..1. Call again to go on, 0 and 0 to stop. */
  rumble(strong: number, weak: number): void;
  readonly gamepadName: string | null;
  /** The device used last, in the menus too, for wording hints. */
  readonly device: Device;
}

export const PlayerInputService = defineService<PlayerInput>('input.player');
export const ActionPressed = defineEvent<Action>('input.action');
