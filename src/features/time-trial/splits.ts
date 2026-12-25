/** Into how many parts of equal length a lap is cut. */
export const PARTS = 24;

/** Where the player gains on the ghost and where they lose, part by part. A part keeps its value until it is driven again. */
export interface Splits {
  /** Seconds lost in each part, negative for time gained. Null where nothing is known. */
  readonly parts: readonly (number | null)[];
  /** The car is on the start line, level with the ghost. */
  start(): void;
  /** `at` is how much of the lap is driven, 0 to 1, and `delta` the gap to the ghost there, null when it cannot be told. */
  follow(at: number, delta: number | null): void;
  /** The lap is complete, with this gap at the line. */
  finish(delta: number): void;
  clear(): void;
}

export const createSplits = (): Splits => {
  const parts = new Array<number | null>(PARTS).fill(null);
  let part = PARTS;
  /** The gap on entering the part. */
  let entry: number | null = null;
  return {
    parts,
    start: () => {
      part = 0;
      entry = 0;
    },
    follow: (at, delta) => {
      const now = Math.min(PARTS - 1, Math.floor(at * PARTS));
      // A marshal can put the car back a little: that costs time in the part it had reached.
      if (part >= PARTS || now <= part) return;
      parts[part] = now === part + 1 && delta !== null && entry !== null ? delta - entry : null;
      for (let i = part + 1; i < now; i++) parts[i] = null;
      part = now;
      entry = delta;
    },
    finish: (delta) => {
      if (part === PARTS - 1) parts[part] = entry === null ? null : delta - entry;
      part = PARTS;
    },
    clear: () => {
      parts.fill(null);
      part = PARTS;
    },
  };
};
