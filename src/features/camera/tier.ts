/** Finds the quality this computer can draw smoothly, from the time between frames in the races it shows. */

type Quality = 'low' | 'medium' | 'high';

/** Seconds of a session that do not count: shaders and caches are still warming up. */
const WARM = 2;
/** Frames that make a judgement, and how many are kept. */
const ENOUGH = 240;
const KEPT = 1200;
/** Longer than this was the window in the background or a hiccup, not a frame, s. */
const HICCUP = 0.25;
/** A picture that comes this quickly leaves room for more. Screens with 50 pictures a second count, s. */
const SMOOTH = 1 / 48;
/** Slower than this a quality is too much for the computer, s. Medium has to be hard to play before the look is given up. */
const TOO_SLOW: Readonly<Record<Quality, number>> = { low: Infinity, medium: 1 / 22, high: 1 / 45 };
const LADDER: readonly Quality[] = ['low', 'medium', 'high'];

export interface TierJudge {
  readonly tier: Quality;
  /** The time one frame took, s. */
  frame(seconds: number): void;
  /** Between two races: weighs up the last one and returns the quality for the next. */
  settle(): Quality;
  /** Forgets everything and starts in the middle. */
  reset(): void;
  dump(): unknown;
  load(data: unknown): void;
}

export const createTierJudge = (): TierJudge => {
  let tier: Quality = 'medium';
  /** The lowest quality that proved too much. It is not tried again. */
  let failed: Quality | null = null;
  let seen = 0;
  let count = 0;
  const frames = new Float32Array(KEPT);
  const forget = (): void => {
    seen = count = 0;
  };
  return {
    get tier() {
      return tier;
    },
    frame: (seconds) => {
      if (!(seconds > 0) || seconds > HICCUP) return;
      seen += seconds;
      if (seen > WARM) frames[count++ % KEPT] = seconds;
    },
    settle: () => {
      const sorted = frames.slice(0, Math.min(count, KEPT)).sort();
      const median = sorted[sorted.length >> 1] ?? 0;
      const judged = count >= ENOUGH;
      forget();
      if (!judged) return tier;
      const at = LADDER.indexOf(tier);
      const above = LADDER[at + 1];
      if (median > TOO_SLOW[tier]) {
        failed = tier;
        tier = LADDER[at - 1] ?? tier;
      } else if (median <= SMOOTH && above && above !== failed) tier = above;
      return tier;
    },
    reset: () => {
      tier = 'medium';
      failed = null;
      forget();
    },
    dump: () => ({ tier, failed }),
    load: (data) => {
      const { tier: t, failed: f } = (data ?? {}) as { tier?: unknown; failed?: unknown };
      tier = LADDER.find((q) => q === t) ?? 'medium';
      failed = LADDER.find((q) => q === f) ?? null;
      forget();
    },
  };
};
