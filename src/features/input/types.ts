import { defineEvent, defineService } from '@/shared';

/** Buttons that do something once per press. */
export type Action = 'reset' | 'pause' | 'camera';
/** Everything that can be bound to a key. */
export type Control = Action | 'left' | 'right' | 'throttle' | 'brake' | 'lookBack';

/** What the player is holding. */
export type Device = 'keys' | 'pad' | 'touch';

/** The controls of one driver. */
export interface Hands {
  /** -1 left .. +1 right, ramped for keys, direct for sticks. */
  readonly steer: number;
  readonly throttle: number;
  readonly brake: number;
  /** The pedals are keys, buttons or a spot on the glass, which know only on and off. */
  readonly onOff: boolean;
  /** Advances the key ramps. The race calls it once per physics step, before reading the values. */
  step(dt: number): void;
  readonly lookingBack: boolean;
  /** The device used last, in the menus too, for wording hints. */
  readonly device: Device;
  /** KeyboardEvent.code that calls a marshal. */
  readonly resetKey: string;
  /** Shakes the gamepad for a moment if it is the device in use, strengths 0..1. Call again to go on, 0 and 0 to stop. */
  rumble(strong: number, weak: number): void;
}

export interface PlayerInput {
  /** The controls of the player who owns the save file, or of whoever drives alone. */
  readonly own: Hands;
  /** The second driver's controls. At rest unless two share the machine. */
  readonly guest: Hands;
  /** Deals keys and gamepads out to two drivers, or gives them all back to one. */
  share(on: boolean): void;
  /** KeyboardEvent.code values per control. */
  readonly bindings: Readonly<Record<Control, readonly string[]>>;
  /** Replaces the first key of a control. A control that loses its only key gets the replaced one. */
  bind(control: Control, code: string): void;
  resetBindings(): void;
  /** On-screen controls write here; null hands control back to keys and gamepad. */
  setTouch(value: { steer: number; throttle: number; brake: number } | null): void;
  press(action: Action): void;
  readonly gamepadName: string | null;
}

export const PlayerInputService = defineService<PlayerInput>('input.player');
export const ActionPressed = defineEvent<Action>('input.action');
/** The second driver calls a marshal. Everything else on their side of the keyboard only drives. */
export const GuestReset = defineEvent<null>('input.guestReset');
