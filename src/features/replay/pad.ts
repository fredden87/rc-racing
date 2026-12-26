/** Gamepad controls of the replay. No DOM here: the pad is handed in. */
import type { ReplayDeck } from './types';
import { SEEK } from './types';

export type BarButton = 'play' | 'speed' | 'photo' | 'exit' | 'moment' | 'car';

export interface PadReading {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly value: number }[];
}

const DEADZONE = 0.15;
/** Radians per second at full stick, and how fast a full trigger moves in or out. */
const TURN = 2.4;
const TILT = 1.3;
const ZOOM = 1.6;
const REPEAT_AFTER = 0.4;
const REPEAT_EVERY = 0.15;
/** X changes the camera and Start leaves; those arrive as actions of the input slice. */
const [A, B, Y, LB, RB, LT, RT, UP, DOWN, LEFT, RIGHT] = [0, 1, 3, 4, 5, 6, 7, 12, 13, 14, 15] as const;

export const stick = (v = 0): number => (Math.abs(v) < DEADZONE ? 0 : (v - Math.sign(v) * DEADZONE) / (1 - DEADZONE));

/** `press` clicks a button of the bar, so that it sounds and answers as with the mouse. */
export const createReplayPad = (deck: ReplayDeck, press: (button: BarButton) => void): ((pad: PadReading | null, dt: number) => void) => {
  // The button that opened the replay is still down on the first frames.
  let armed = false;
  let held = -1;
  let wait = 0;
  const act = (button: number): void => {
    if (button === A) press('play');
    else if (button === B) press('exit');
    else if (button === RB) press('speed');
    else if (button === Y) press('photo');
    else if (button === LB) press('moment');
    else if (button === DOWN) press('car');
    else if (button === UP) deck.nextCar(-1);
    else deck.seek(deck.time + (button === RIGHT ? SEEK : -SEEK));
  };
  return (pad, dt) => {
    if (!pad) return;
    const value = (i: number): number => pad.buttons[i]?.value ?? 0;
    const turn = stick(pad.axes[2]);
    const tilt = stick(pad.axes[3]);
    const zoom = value(LT) - value(RT);
    const down = [A, B, Y, LB, RB, UP, DOWN, LEFT, RIGHT].find((i) => value(i) > 0.5);
    if (down === undefined && Math.abs(zoom) < 0.5) armed = true;
    if (!armed) return;
    if (turn !== 0 || tilt !== 0 || Math.abs(zoom) > 0.05) deck.look(turn * TURN * dt, tilt * TILT * dt, Math.exp(zoom * ZOOM * dt));
    if (down === undefined) held = -1;
    else if (down !== held) {
      held = down;
      wait = REPEAT_AFTER;
      act(down);
    } else if (down === LEFT || down === RIGHT) {
      wait -= dt;
      if (wait <= 0) {
        wait = REPEAT_EVERY;
        act(down);
      }
    }
  };
};
