/** Where a body shell is scraped: a few worn patches in car space, each growing with every knock it takes. */
import { clamp01 } from '@/shared';

/** Patches a car can have at once. */
export const PATCHES = 8;
/** Knocks closer to a patch than this wear the same place, metres. */
const NEAR = 0.07;

export interface Scuffs {
  /** x, y, z and wear, 0..1, of each patch. */
  readonly patches: Float32Array;
  /** Wears the car at this point by so much. False when nothing changed. */
  wear(x: number, y: number, z: number, amount: number): boolean;
}

export const createScuffs = (): Scuffs => {
  const patches = new Float32Array(PATCHES * 4);
  return {
    patches,
    wear: (x, y, z, amount) => {
      if (amount <= 0) return false;
      let slot = 0;
      let least = Infinity;
      for (let i = 0; i < patches.length; i += 4) {
        const worn = patches[i + 3] as number;
        if (worn > 0 && Math.hypot((patches[i] as number) - x, (patches[i + 1] as number) - y, (patches[i + 2] as number) - z) < NEAR) {
          // The patch creeps towards the new knock, and wears more slowly the more it has had.
          const pull = amount / (worn + amount);
          patches[i] = (patches[i] as number) + (x - (patches[i] as number)) * pull;
          patches[i + 1] = (patches[i + 1] as number) + (y - (patches[i + 1] as number)) * pull;
          patches[i + 2] = (patches[i + 2] as number) + (z - (patches[i + 2] as number)) * pull;
          patches[i + 3] = clamp01(worn + amount * (1 - worn));
          return true;
        }
        if (worn < least) {
          least = worn;
          slot = i;
        }
      }
      // A full car keeps its worst patches.
      if (least >= amount) return false;
      patches[slot] = x;
      patches[slot + 1] = y;
      patches[slot + 2] = z;
      patches[slot + 3] = clamp01(amount);
      return true;
    },
  };
};
