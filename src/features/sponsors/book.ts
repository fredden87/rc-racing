import type { BrandId, SaveSection } from '@/shared';
import type { Difficulty } from '@/features/ai-drivers';
import type { Ranked } from '@/features/progression';
import type { ResultRow } from '@/features/race';
import type { Driven, Entered } from './firms';
import { FIRMS, firmOf, LEVELS, RACES, SMALLEST } from './firms';
import type { Deal, Offer, Outcome, Sponsors } from './types';

const ORDER: Readonly<Record<Difficulty, number>> = { easy: 0, medium: 1, hard: 2 };

export interface SponsorHooks {
  /** The club ranking, best first. */
  readonly table: () => readonly Ranked[];
  readonly pay: (credits: number, reason: string) => void;
  readonly changed: () => void;
  /** The best deal a firm has to offer was met. */
  readonly works: () => void;
}

export interface SponsorBook {
  readonly service: Sponsors;
  readonly section: SaveSection;
  /** Books a main that is over. Null for anything that is none, or that was driven without the sticker. */
  race(driven: Driven | null): void;
}

const mains = (n: number): string => `${n} ${n === 1 ? 'main' : 'mains'}`;

/** Deals between the player and the firms round the track: one at a time, for a few mains. */
export const createSponsorBook = ({ table, pay, changed, works }: SponsorHooks): SponsorBook => {
  let deal: Deal | null = null;
  let met = new Map<BrandId, number>();
  let last: Outcome | null = null;
  const handlers = new Set<() => void>();
  const touched = (): void => {
    for (const h of [...handlers]) h();
  };

  const levelOf = (id: BrandId): number => Math.min(met.get(id) ?? 0, LEVELS.length - 1);
  /** The one to beat: just above the player on the ranking, or just below the leader. */
  const rivalNow = (): string => {
    const rows = table();
    const at = rows.findIndex((r) => r.isPlayer);
    return (rows[at - 1] ?? rows[at + 1])?.name ?? '';
  };
  const worth = (credits: number, level: number): number => Math.round((credits * (LEVELS[level]?.pay ?? 1)) / 10) * 10;

  const outside = (race: Entered): string | null => {
    if (!deal) return null;
    const field = LEVELS[deal.level]?.field ?? 'easy';
    if (race.cars < SMALLEST) return `it wants ${SMALLEST} cars or more`;
    if (ORDER[race.difficulty] < ORDER[field]) return `it wants a ${field} field${field === 'medium' ? ' or a hard one' : ''}`;
    return deal.firm.outside(race);
  };

  /** Why the deal is not about this race, now that it is known who drives in it and from where. */
  const uncounted = (race: Driven, me: ResultRow, { firm, rival }: Deal): string | null => outside(race) ?? (firm.onTheDay && !firm.onTheDay(race, me, rival) ? `it counts ${firm.scope}` : null);

  return {
    service: {
      get deal() {
        return deal;
      },
      get offers() {
        const place = table().findIndex((r) => r.isPlayer) + 1;
        const rival = rivalNow();
        return FIRMS.map((firm): Offer => {
          const level = levelOf(firm.id);
          return { firm, level, pay: worth(firm.pay, level), bonus: worth(firm.bonus, level), task: firm.task(rival), met: met.get(firm.id) ?? 0, open: place <= firm.rank };
        });
      },
      get last() {
        return last;
      },
      sign: (id) => {
        const firm = firmOf(id);
        if (deal || table().findIndex((r) => r.isPlayer) + 1 > firm.rank) return false;
        deal = { firm, level: levelOf(id), raced: 0, good: 0, rival: rivalNow() };
        last = null;
        touched();
        changed();
        return true;
      },
      leave: () => {
        if (!deal) return;
        deal = null;
        last = null;
        touched();
        changed();
      },
      outside,
      watch: (race) => {
        const row = race.results.find((r) => r.isPlayer);
        if (!deal || !row || uncounted(race, row, deal)) return null;
        const { firm, rival } = deal;
        // As if the flag fell now.
        const me = { ...row, time: row.time ?? 0 };
        return { brand: firm.id, brief: firm.brief(rival), state: firm.gone?.(race) ? 'gone' : firm.good(race, me, rival) ? 'on' : 'off' };
      },
      onChange: (handler) => {
        handlers.add(handler);
        return () => handlers.delete(handler);
      },
    },
    race: (driven) => {
      last = null;
      const me = driven?.results.find((r) => r.isPlayer);
      if (!deal || !driven || !me) return;
      const { firm, level, rival } = deal;
      const brand = firm.id;
      const reason = uncounted(driven, me, deal);
      if (reason) {
        last = { brand, kind: 'uncounted', text: `This main did not count: ${reason}.` };
        return;
      }
      const good = me.laps > 0 && firm.good(driven, me, rival);
      const now: Deal = { ...deal, raced: deal.raced + 1, good: deal.good + (good ? 1 : 0) };
      const missing = firm.need - now.good;
      const left = RACES - now.raced;
      if (missing <= 0) {
        met.set(brand, (met.get(brand) ?? 0) + 1);
        deal = null;
        const next = LEVELS[levelOf(brand)];
        last = { brand, kind: 'met', text: level < levelOf(brand) ? `Deal met. The next one pays more and wants a ${next?.field} field.` : 'Deal met. They would like to sign you again.' };
      } else if (missing > left) {
        deal = null;
        last = { brand, kind: 'over', text: `${now.good} of ${firm.need}, and too few mains left. The deal is over.` };
      } else {
        deal = now;
        last = { brand, kind: good ? 'good' : 'missed', text: `${good ? 'That is what they pay for' : 'Not what they pay for'}. ${now.good} of ${firm.need}, ${mains(left)} to go.` };
      }
      touched();
      changed();
      if (good) pay(worth(firm.pay, level), `Sponsor: ${firm.paid}`);
      if (last.kind === 'met') {
        pay(worth(firm.bonus, level), 'Sponsor: deal met');
        if (level === LEVELS.length - 1) works();
      }
    },
    section: {
      id: 'sponsors',
      version: 1,
      dump: () => ({
        met: Object.fromEntries(met),
        deal: deal && { firm: deal.firm.id, level: deal.level, raced: deal.raced, good: deal.good, rival: deal.rival },
      }),
      load: (data) => {
        const object = (v: unknown): Record<string, unknown> => {
          if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Error('bad sponsors');
          return v as Record<string, unknown>;
        };
        const count = (v: unknown, max: number): number => {
          if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > max) throw new Error('bad sponsors');
          return v;
        };
        const root = object(data);
        const known = object(root['met']);
        const loaded = new Map<BrandId, number>();
        for (const { id } of FIRMS) if (known[id] !== undefined) loaded.set(id, count(known[id], 1e6));
        let running: Deal | null = null;
        if (root['deal'] !== null) {
          const d = object(root['deal']);
          const firm = FIRMS.find((f) => f.id === d['firm']);
          if (!firm || typeof d['rival'] !== 'string') throw new Error('bad sponsors');
          const raced = count(d['raced'], RACES - 1);
          running = { firm, level: count(d['level'], LEVELS.length - 1), raced, good: count(d['good'], Math.min(raced, firm.need - 1)), rival: d['rival'] };
        }
        met = loaded;
        deal = running;
        last = null;
        touched();
      },
      reset: () => {
        met = new Map();
        deal = null;
        last = null;
        touched();
      },
    },
  };
};
