import { BOULDERS } from '@/features/tracks';
import type { Score } from './card';
import { better } from './card';

/** The player's best go on every course. */
export interface CrawlBook {
  best(courseId: string): Score | null;
  /** True when it is the best so far. */
  note(courseId: string, score: Score): boolean;
  dump(): unknown;
  load(data: unknown): void;
  reset(): void;
}

const number = (v: unknown): number => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1e5) throw new Error('not a number a judge would write down');
  return v;
};

export const createCrawlBook = (): CrawlBook => {
  let bests = new Map<string, Score>();
  return {
    best: (id) => bests.get(id) ?? null,
    note: (id, score) => {
      const before = bests.get(id);
      if (before && !better(score, before)) return false;
      bests.set(id, score);
      return true;
    },
    dump: () => Object.fromEntries(bests),
    load: (data) => {
      const d = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>;
      const next = new Map<string, Score>();
      for (const { id } of BOULDERS) {
        const v = d[id];
        if (typeof v !== 'object' || v === null) continue;
        const { points, time } = v as Record<string, unknown>;
        next.set(id, { points: number(points), time: time === null ? null : number(time) });
      }
      bests = next;
    },
    reset: () => {
      bests = new Map();
    },
  };
};
