import type { JumpNote, TrickName } from './tricks';

/** What the club has written down about the player's runs. */
export interface TrickBook {
  readonly best: number;
  /** How often each trick has been landed, over all runs. */
  readonly landed: ReadonlyMap<string, number>;
  /** Books a run. True when it is the best so far. */
  book(score: number, notes: readonly JumpNote[]): boolean;
  dump(): unknown;
  load(data: unknown): void;
  reset(): void;
}

export const TRICKS: readonly TrickName[] = ['Big air', 'Backflip', 'Front flip', 'Double backflip', 'Double front flip', 'Triple backflip', 'Triple front flip'];

const whole = (v: unknown): number => {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 1e7) throw new Error('a run is counted in whole numbers');
  return v;
};

export const createTrickBook = (): TrickBook => {
  let best = 0;
  let landed = new Map<string, number>();
  return {
    get best() {
      return best;
    },
    get landed() {
      return landed;
    },
    book: (score, notes) => {
      for (const n of notes) if (n.kind === 'landed') landed.set(n.name, (landed.get(n.name) ?? 0) + 1);
      const record = score > best;
      best = Math.max(best, score);
      return record;
    },
    dump: () => ({ best, landed: Object.fromEntries(landed) }),
    load: (data) => {
      const d = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>;
      const next = whole(d['best']);
      const list = (typeof d['landed'] === 'object' && d['landed'] !== null ? d['landed'] : {}) as Record<string, unknown>;
      const counts = new Map(TRICKS.flatMap((t) => (list[t] === undefined ? [] : [[t as string, whole(list[t])] as const])));
      best = next;
      landed = counts;
    },
    reset: () => {
      best = 0;
      landed = new Map();
    },
  };
};
