import { RALLIES } from './rally';

export interface RallyBest {
  readonly place: number;
  readonly total: number;
}
/** What the club has written down about the player's rallies. */
export interface RallyBook {
  best(id: string): RallyBest | null;
  /** Notes a rally driven to its end. True when it is the quickest so far. */
  note(id: string, result: RallyBest): boolean;
  dump(): unknown;
  /** Throws on malformed data and then changes nothing. */
  load(data: unknown): void;
  reset(): void;
}

export const createRallyBook = (): RallyBook => {
  let bests = new Map<string, RallyBest>();
  return {
    best: (id) => bests.get(id) ?? null,
    note: (id, { place, total }) => {
      const before = bests.get(id);
      // The best place and the best time may come from two different days.
      bests.set(id, { place: Math.min(place, before?.place ?? Infinity), total: Math.min(total, before?.total ?? Infinity) });
      return !before || total < before.total;
    },
    dump: () => Object.fromEntries(bests),
    load: (data) => {
      const read = new Map<string, RallyBest>();
      const all = typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
      for (const { id } of RALLIES) {
        const v = all[id];
        if (v === undefined) continue;
        const { place, total } = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
        if (typeof place !== 'number' || !Number.isInteger(place) || place < 1 || place > 6 || typeof total !== 'number' || !(total > 0 && total < 1e5)) throw new Error('rally: bad result');
        read.set(id, { place, total });
      }
      bests = read;
    },
    reset: () => {
      bests = new Map();
    },
  };
};
