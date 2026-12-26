import type { SaveSection } from '@/shared';
import { CARS } from '@/features/cars';
import type { CarLog, LogBook } from './types';

export interface LogKeeper {
  readonly service: LogBook;
  readonly section: SaveSection;
  /** The player came round in this car, on a lap of so many metres. */
  lap(carId: string, metres: number): void;
  /** The player finished a main with others in it. */
  main(carId: string, place: number, marshals: number): void;
}

const FIELDS = ['laps', 'metres', 'mains', 'wins', 'podiums', 'marshals'] as const;
type Entry = Record<(typeof FIELDS)[number], number>;
const blank = (): Entry => ({ laps: 0, metres: 0, mains: 0, wins: 0, podiums: 0, marshals: 0 });

/** What every car has done with the player at the wheel. */
export const createLogBook = (changed: () => void): LogKeeper => {
  let logs = new Map<string, Entry>();
  // Cars lent for an evening on the rocks or the drift course have no page.
  const page = (carId: string): Entry | null => {
    if (!CARS.some((c) => c.id === carId)) return null;
    const entry = logs.get(carId) ?? blank();
    logs.set(carId, entry);
    return entry;
  };

  return {
    service: {
      of: (carId): CarLog => logs.get(carId) ?? blank(),
      get total() {
        const sum = blank();
        for (const log of logs.values()) for (const f of FIELDS) sum[f] += log[f];
        return sum;
      },
    },
    lap: (carId, metres) => {
      const log = page(carId);
      if (!log) return;
      log.laps++;
      log.metres += metres;
      changed();
    },
    main: (carId, place, marshals) => {
      const log = page(carId);
      if (!log) return;
      log.mains++;
      if (place === 1) log.wins++;
      if (place <= 3) log.podiums++;
      log.marshals += marshals;
      changed();
    },
    section: {
      id: 'logbook',
      version: 1,
      dump: () => Object.fromEntries([...logs].map(([id, log]) => [id, { ...log, metres: Math.round(log.metres) }])),
      load: (data) => {
        const object = (v: unknown): Record<string, unknown> => {
          if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Error('bad log book');
          return v as Record<string, unknown>;
        };
        const root = object(data);
        const loaded = new Map<string, Entry>();
        for (const { id } of CARS) {
          if (root[id] === undefined) continue;
          const saved = object(root[id]);
          const log = blank();
          for (const f of FIELDS) {
            const v = saved[f];
            if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 1e12) throw new Error('bad log book');
            log[f] = v;
          }
          loaded.set(id, log);
        }
        logs = loaded;
      },
      reset: () => {
        logs = new Map();
      },
    },
  };
};
