/** Gamepad controls of the photo mode. No DOM here: the pad is handed in. */
import type { PadReading } from './pad';
import { stick } from './pad';
import type { PhotoDial } from './photo';
import type { ReplayDeck } from './types';
import { FRAME } from './types';

export interface PhotoGrip {
  /** Turns a dial by so much: the lens by a share of itself, the others by their own units. */
  turn(dial: PhotoDial, by: number): void;
  press(button: 'take' | 'exit' | 'car'): void;
}

/** Per second at full stick or with a button held. */
const LOOK = 1.6;
const ZOOM = 1.2;
const SHIFT = 0.7;
const LENS = 0.8;
const BLUR = 0.5;
const TILT = 25;
const REPEAT_AFTER = 0.4;
const REPEAT_EVERY = 0.1;
/** X changes the format and Start leaves; those arrive as actions of the input slice. */
const [A, B, Y, LB, RB, LT, RT, L3, R3, UP, DOWN, LEFT, RIGHT] = [0, 1, 3, 4, 5, 6, 7, 10, 11, 12, 13, 14, 15] as const;

export const createPhotoPad = (deck: Pick<ReplayDeck, 'look' | 'wind'>, grip: PhotoGrip): ((pad: PadReading | null, dt: number) => void) => {
  // The button that opened the photo mode is still down on the first frames.
  let armed = false;
  let held = -1;
  let wait = 0;
  return (pad, dt) => {
    if (!pad) return;
    const value = (i: number): number => pad.buttons[i]?.value ?? 0;
    const on = (i: number): number => (value(i) > 0.5 ? 1 : 0);
    const down = [A, B, Y, LEFT, RIGHT].find((i) => on(i));
    if (down === undefined) armed = true;
    if (!armed) return;
    const [x, y, turn, tilt] = [0, 1, 2, 3].map((i) => stick(pad.axes[i])) as [number, number, number, number];
    const zoom = value(LT) - value(RT);
    if (turn !== 0 || tilt !== 0 || Math.abs(zoom) > 0.05) deck.look(turn * LOOK * dt, tilt * LOOK * dt, Math.exp(zoom * ZOOM * dt));
    const dials: readonly (readonly [PhotoDial, number])[] = [
      ['across', x * SHIFT],
      ['up', -y * SHIFT],
      ['lens', (on(RB) - on(LB)) * LENS],
      ['blur', (on(UP) - on(DOWN)) * BLUR],
      ['tilt', (on(R3) - on(L3)) * TILT],
    ];
    for (const [dial, by] of dials) if (by !== 0) grip.turn(dial, by * dt);
    if (down === undefined) {
      held = -1;
      return;
    }
    const winds = down === LEFT || down === RIGHT;
    if (down === held) {
      wait -= dt;
      if (!winds || wait > 0) return;
      wait = REPEAT_EVERY;
    } else {
      held = down;
      wait = REPEAT_AFTER;
    }
    if (winds) deck.wind(down === RIGHT ? FRAME : -FRAME);
    else grip.press(down === A ? 'take' : down === B ? 'exit' : 'car');
  };
};
