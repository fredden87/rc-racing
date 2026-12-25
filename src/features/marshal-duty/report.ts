import type { Tally } from './duty';

/** The books of the player's shifts: how many cars they have put back, and their best shift. */
export interface DutyBook {
  readonly best: number;
  readonly cars: number;
  /** Books a shift. True when it is the best so far. */
  book(tally: Tally): boolean;
  dump(): unknown;
  load(data: unknown): void;
  reset(): void;
}

const whole = (v: unknown): number => {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 1e7) throw new Error('a shift is counted in whole numbers');
  return v;
};

export const createDutyBook = (): DutyBook => {
  let best = 0;
  let cars = 0;
  return {
    get best() {
      return best;
    },
    get cars() {
      return cars;
    },
    book: ({ points, back }) => {
      cars += back;
      const record = points > best;
      best = Math.max(best, points);
      return record;
    },
    dump: () => ({ best, cars }),
    load: (data) => {
      const d = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>;
      const next = { best: whole(d['best']), cars: whole(d['cars']) };
      best = next.best;
      cars = next.cars;
    },
    reset: () => {
      best = 0;
      cars = 0;
    },
  };
};
