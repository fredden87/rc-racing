import type { Difficulty, Habit } from './types';

/** How one kind of driver drives. The car and its physics are always the player's. */
export interface Style {
  /** Share of the tyre's grip used in corners, and the extra a skill of 1 adds. */
  readonly grip: number;
  readonly gripSkill: number;
  /** Share of the best driver's speed that the weakest of the field gives away. Those between them are spread evenly. */
  readonly spread: number;
  /** Share of the braking the car is capable of. */
  readonly braking: number;
  /** Largest trigger pull and the speed the driver never exceeds, m/s. */
  readonly throttle: number;
  readonly top: number;
  /** How far past the end of a down slope the driver is happy to land, m. */
  readonly overshoot: number;
  /** Speed over rollers, as a multiple of the speed at which a wheel just leaves the crest. */
  readonly rollers: number;
  /** Chance of a slip each time one could happen. */
  readonly mistakes: number;
  /** Metres between two lapses, on average: a look away at the turn-in, and the car runs straight on. */
  readonly lapse: number;
  /** Share of the racing line's offset actually used. */
  readonly line: number;
  /** Part of that the weakest of the field has yet to find. The best of the field uses all of it. */
  readonly astray: number;
  /** How fast the thumb moves the steering wheel, full locks per second. */
  readonly wheel: number;
  /** Speed over the plan the driver risks for the few seconds it takes to get past, 1 = none. */
  readonly push: number;
  /** How far the driver moves over to hold a place, m. */
  readonly hold: number;
}

export const STYLES: Readonly<Record<Difficulty, Style>> = {
  easy: { grip: 0.38, gripSkill: 0.065, spread: 0.34, braking: 0.24, throttle: 0.7, top: 9.5, overshoot: 0.35, rollers: 1.7, mistakes: 0.6, lapse: 450, line: 0.8, astray: 0.5, wheel: 7, push: 1.06, hold: 0 },
  medium: { grip: 0.54, gripSkill: 0.065, spread: 0.22, braking: 0.36, throttle: 0.9, top: 14, overshoot: 0.85, rollers: 2.1, mistakes: 0.33, lapse: 800, line: 0.92, astray: 0, wheel: 11, push: 1.08, hold: 0.22 },
  hard: { grip: 0.71, gripSkill: 0.06, spread: 0, braking: 0.44, throttle: 1, top: 40, overshoot: 1.3, rollers: 2.25, mistakes: 0.12, lapse: 3000, line: 1, astray: 0, wheel: 16, push: 1.04, hold: 0.22 },
};

/**
 * What makes one driver of a field another than the next. None of them is quicker for it over a race: whoever risks
 * more on a lap pays for it in the next.
 */
export const styleOf = (difficulty: Difficulty, habit?: Habit): Style => {
  const style = STYLES[difficulty];
  switch (habit) {
    case 'wall':
      return { ...style, hold: style.hold * 1.8 };
    case 'diver':
      return { ...style, push: style.push + 0.015, mistakes: style.mistakes * 1.6 };
    case 'steady':
      return { ...style, mistakes: style.mistakes * 0.35, lapse: style.lapse * 2.5, grip: style.grip * 0.994 };
    case 'wild':
      return { ...style, mistakes: style.mistakes * 1.5, lapse: style.lapse * 0.6, grip: style.grip * 1.03 };
    default:
      return style;
  }
};
