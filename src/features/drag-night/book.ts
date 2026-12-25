import type { PowerType } from '@/features/powertrain';

export interface BestPass {
  readonly time: number;
  /** m/s. */
  readonly speed: number;
  readonly carId: string;
}
type Bests = Readonly<Partial<Record<PowerType, BestPass>>>;

/** What the club has written down about the player's drag nights. */
export interface DragBook {
  /** Evenings won, by company: winning in one opens the next. */
  readonly won: readonly number[];
  /** Quickest clean reaction, s. */
  readonly reaction: number | null;
  readonly best: Bests;
  /** Notes a clean pass. True when it is the quickest with this kind of power. */
  pass(power: PowerType, reaction: number, best: BestPass): boolean;
  win(company: number): void;
  dump(): unknown;
  load(data: unknown): void;
  reset(): void;
}

const COMPANIES = 3;
const positive = (v: unknown): number => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1e6) throw new Error('not a number a drag night would write down');
  return v;
};
const object = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {});

export const createDragBook = (): DragBook => {
  let won: number[] = [];
  let reaction: number | null = null;
  let best: Bests = {};
  const clear = (): void => {
    won = Array.from({ length: COMPANIES }, () => 0);
    reaction = null;
    best = {};
  };
  clear();
  return {
    get won() {
      return won;
    },
    get reaction() {
      return reaction;
    },
    get best() {
      return best;
    },
    pass: (power, thumb, pass) => {
      if (reaction === null || thumb < reaction) reaction = thumb;
      const before = best[power];
      if (before && before.time <= pass.time) return false;
      best = { ...best, [power]: pass };
      return true;
    },
    win: (company) => {
      won = won.map((n, i) => (i === company ? n + 1 : n));
    },
    dump: () => ({ won, reaction, best }),
    load: (data) => {
      const d = object(data);
      const list = Array.isArray(d['won']) ? (d['won'] as unknown[]) : [];
      const counts = Array.from({ length: COMPANIES }, (_, i) => Math.floor(positive(list[i] ?? 0)));
      const thumb = typeof d['reaction'] === 'number' ? positive(d['reaction']) : null;
      const passes: Partial<Record<PowerType, BestPass>> = {};
      for (const power of ['electric', 'nitro'] as const) {
        const p = object(object(d['best'])[power]);
        if (typeof p['carId'] === 'string') passes[power] = { time: positive(p['time']), speed: positive(p['speed']), carId: p['carId'] };
      }
      won = counts;
      reaction = thumb;
      best = passes;
    },
    reset: clear,
  };
};
