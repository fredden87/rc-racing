import { clamp01 } from '@/shared';
import type { ContactKind } from '@/features/vehicle-dynamics';

/** Speed of a knock, m/s, that shakes the heavy motor at full strength. */
const FULL: Readonly<Record<ContactKind, number>> = { landing: 3.2, wall: 5, car: 4, ground: 4 };
/** Slower than this is the suspension at work. */
const SOFT = 0.7;
/** Seconds a knock takes to fade to a third. */
const FADE = 0.09;

/** What the wheels tell the hands. */
export interface Feel {
  readonly speed: number;
  /** Mean height of the bumps under the wheels on the ground, m; 0 in the air. */
  readonly bumps: number;
  /** Fastest any tread slides over the ground, m/s. */
  readonly slide: number;
}

/** Strength of the two motors of a gamepad, 0..1: knocks on the heavy one, ground and tyres faintly on the light one. */
export const createRumble = () => {
  let knock = 0;
  const out = {
    strong: 0,
    weak: 0,
    knock: (kind: ContactKind, speed: number): void => {
      if (speed > SOFT) knock = Math.max(knock, clamp01((speed - SOFT) / (FULL[kind] - SOFT)));
    },
    step: (dt: number, feel: Feel): void => {
      out.strong = knock;
      const ground = clamp01(feel.bumps / 0.009) * clamp01(feel.speed / 9) * 0.22;
      const tyres = clamp01((feel.slide - 1.2) / 5) * 0.16;
      out.weak = clamp01(ground + tyres + knock * 0.4);
      knock *= Math.exp(-dt / FADE);
      if (knock < 0.02) knock = 0;
    },
    clear: (): void => {
      knock = out.strong = out.weak = 0;
    },
  };
  return out;
};
