import type { Difficulty } from '@/features/ai-drivers';
import { DRIVERS } from '@/features/race';
import type { ResultRow } from '@/features/race';
import type { SaveSection } from '@/shared';
import { clamp } from '@/shared';
import type { ClubRanking, Ranked, RankingMove } from './types';

/** Points of a newcomer, and of the last of the five regulars. Every one before that has a step more. */
const NEWCOMER = 800;
const REGULAR = 1000;
const STEP = 15;
/** Points at stake between two drivers in one race. */
const STAKE = 10;
/** What the same people are worth when they take it easy or race in earnest. */
const EFFORT: Readonly<Record<Difficulty, number>> = { easy: -280, medium: 0, hard: 260 };
/** The regulars race each other every week, without the player too, so they drift back to what they are worth. */
const HABIT = 0.04;

interface Standing {
  points: number;
  /** Races against the player, and how many of those the player finished ahead. */
  met: number;
  beaten: number;
}

const fresh = (): Standing[] => DRIVERS.map((_, i) => ({ points: REGULAR + (DRIVERS.length - 1 - i) * STEP, met: 0, beaten: 0 }));

/** The chance of finishing ahead of somebody with this many points more. */
const chance = (more: number): number => 1 / (1 + 10 ** (more / 400));

export interface RankingBook {
  readonly service: ClubRanking;
  readonly section: SaveSection;
  /** Books a main with regulars in it. Anything else only clears the last move. */
  race(config: { readonly start: string; readonly difficulty: Difficulty }, results: readonly ResultRow[]): void;
}

/** Where the player stands among the regulars of the club: everybody ahead of whom you finish gives you points, the better they are the more. */
export const createRanking = (changed: () => void): RankingBook => {
  let regulars = fresh();
  let mine = NEWCOMER;
  let races = 0;
  let last: RankingMove | null = null;

  const table = (): Ranked[] =>
    [
      ...DRIVERS.map((d, i): Ranked => {
        const s = regulars[i] as Standing;
        return { name: d.name, number: d.number, isPlayer: false, points: Math.round(s.points), met: s.met, beaten: s.beaten };
      }),
      { name: 'You', number: null, isPlayer: true, points: Math.round(mine), met: races, beaten: 0 },
    ].sort((a, b) => b.points - a.points || Number(a.isPlayer) - Number(b.isPlayer));
  const placeIn = (rows: readonly Ranked[]): number => rows.findIndex((r) => r.isPlayer) + 1;

  return {
    service: {
      get table() {
        return table();
      },
      get races() {
        return races;
      },
      get last() {
        return last;
      },
    },
    race: ({ start, difficulty }, results) => {
      last = null;
      const me = results.find((r) => r.isPlayer);
      const field = results.flatMap((r) => {
        const i = r.isPlayer ? -1 : DRIVERS.findIndex((d) => d.name === r.name);
        return i < 0 ? [] : [{ i, place: r.place }];
      });
      if (start !== 'grid' || !me || field.length === 0) return;
      const before = table();
      let won = 0;
      for (const { i, place } of field) {
        const s = regulars[i] as Standing;
        const ahead = me.place < place;
        const swing = STAKE * ((ahead ? 1 : 0) - chance(s.points + EFFORT[difficulty] - mine));
        won += swing;
        s.points = Math.max(100, s.points - swing);
        s.met++;
        if (ahead) s.beaten++;
      }
      const home = fresh();
      regulars.forEach((s, i) => {
        s.points += ((home[i]?.points ?? s.points) - s.points) * HABIT;
      });
      mine = clamp(mine + won, 100, 4000);
      races++;
      const after = table();
      const behind = (rows: readonly Ranked[]): Set<string> => new Set(rows.slice(placeIn(rows)).map((r) => r.name));
      const had = behind(before);
      const have = behind(after);
      last = {
        from: placeIn(before),
        to: placeIn(after),
        points: Math.round(mine) - (before.find((r) => r.isPlayer)?.points ?? 0),
        passed: [...have].filter((n) => !had.has(n)),
        lostTo: [...had].filter((n) => !have.has(n)),
      };
      changed();
    },
    section: {
      id: 'ranking',
      version: 1,
      dump: () => ({ mine, races, regulars: Object.fromEntries(DRIVERS.map((d, i) => [d.name, { ...regulars[i] }])) }),
      load: (data) => {
        const num = (v: unknown, max: number): number => {
          if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > max) throw new Error('bad ranking');
          return v;
        };
        if (typeof data !== 'object' || data === null) throw new Error('ranking must be an object');
        const o = data as Record<string, unknown>;
        const points = num(o['mine'], 4000);
        const count = num(o['races'], 1e6);
        const saved = (typeof o['regulars'] === 'object' && o['regulars'] !== null ? o['regulars'] : {}) as Record<string, unknown>;
        // Somebody new in the club starts at their own worth.
        const loaded = fresh().map((s, i): Standing => {
          const r = saved[DRIVERS[i]?.name ?? ''];
          if (typeof r !== 'object' || r === null) return s;
          const v = r as Record<string, unknown>;
          return { points: num(v['points'], 4000), met: num(v['met'], 1e6), beaten: num(v['beaten'], 1e6) };
        });
        regulars = loaded;
        mine = points;
        races = count;
        last = null;
      },
      reset: () => {
        regulars = fresh();
        mine = NEWCOMER;
        races = 0;
        last = null;
      },
    },
  };
};
