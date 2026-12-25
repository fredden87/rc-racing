import { createEventBus, createRng, FIXED_DT } from '@/shared';
import type { Difficulty } from '@/features/ai-drivers';
import type { EntryConfig, Lane, Roster, Session, SessionConfig } from '@/features/race';
import { createDragSession, createField } from '@/features/race';
import type { TimeOfDay, Track } from '@/features/tracks';
import { DRAG_STRIP } from '@/features/tracks';

/** Who comes to a drag night. Winning one opens the next. */
export interface Company {
  readonly name: string;
  readonly roster: Roster;
  /** Two more from here fill the eight. */
  readonly guests: Roster;
  readonly difficulty: Difficulty;
  /** Credits for losing the semifinal, losing the final, and winning it. */
  readonly purse: readonly [number, number, number];
}
export const COMPANY: readonly [Company, ...Company[]] = [
  { name: 'Newcomers', roster: 'newcomers', guests: 'members', difficulty: 'easy', purse: [30, 60, 120] },
  { name: 'Club members', roster: 'members', guests: 'newcomers', difficulty: 'medium', purse: [55, 110, 220] },
  { name: 'Regulars', roster: 'regulars', guests: 'members', difficulty: 'hard', purse: [90, 190, 380] },
];
export const ROUNDS = ['Quarterfinal', 'Semifinal', 'Final'] as const;

/** Two cars that met, and what the timing printed for each lane. */
export interface Duel {
  readonly entries: readonly [EntryConfig, EntryConfig];
  readonly slips: readonly [Lane, Lane];
  readonly winner: 0 | 1;
}

/** Eight drivers, who lose once and go home. Never changed in place. */
export interface Evening {
  readonly company: Company;
  readonly seed: number;
  readonly time: TimeOfDay;
  /** Those still in, in the order in which they meet: the first against the second, and so on. */
  readonly drivers: readonly EntryConfig[];
  readonly rounds: readonly (readonly Duel[])[];
  /** Null while the player is in and there is a round to come. */
  readonly ended: 'out' | 'won' | null;
}

const isPlayer = (e: EntryConfig): boolean => e.driver === 'player';

/** Draws the eight from a hat, in cars of every class: the head start makes them equal. */
export const openEvening = (player: EntryConfig, company: Company, time: TimeOfDay, seed: number): Evening => {
  const field = (roster: Roster, count: number, s: number): EntryConfig[] => createField(DRAG_STRIP, null, count, s, { roster, openClass: true, lots: true });
  const rng = createRng(seed);
  const all = [player, ...field(company.roster, 5, seed), ...field(company.guests, 2, seed + 1)];
  const lots = all.map((entry) => ({ entry, lot: rng.next() }));
  return { company, seed, time, drivers: lots.sort((a, b) => a.lot - b.lot).map((l) => l.entry), rounds: [], ended: null };
};

/** The two who meet as pair `n` of the round to come. */
const pairOf = (evening: Evening, n: number): readonly [EntryConfig, EntryConfig] => {
  const [a, b] = [evening.drivers[n * 2], evening.drivers[n * 2 + 1]];
  if (!a || !b) throw new Error('nobody left to meet');
  return [a, b];
};
const pairs = (evening: Evening): number => evening.drivers.length / 2;
/** Which pair of the round to come is the player's. */
const mine = (evening: Evening): number => Math.floor(evening.drivers.findIndex(isPlayer) / 2);

/** Another number for every pass of an evening, and for every try at it. */
const passSeed = (evening: Evening, pair: number): number => evening.seed * 64 + evening.rounds.length * 8 + pair;

export const passOf = (entries: readonly EntryConfig[], time: TimeOfDay, difficulty: Difficulty, assists: SessionConfig['assists'], seed: number, title: string): SessionConfig => ({
  mode: 'drag', title, trackId: DRAG_STRIP.id, time, limit: { kind: 'laps', laps: 1 }, start: 'grid', difficulty, seed, assists, entries,
});

/** The player's next pass. */
export const nextPass = (evening: Evening, assists: SessionConfig['assists']): SessionConfig =>
  passOf(pairOf(evening, mine(evening)), evening.time, evening.company.difficulty, assists, passSeed(evening, mine(evening)), ROUNDS[evening.rounds.length] ?? 'Final');

/** Who the player meets next. */
export const nextRival = (evening: Evening): EntryConfig | null => (evening.ended ? null : (pairOf(evening, mine(evening)).find((e) => !isPlayer(e)) ?? null));

const duelOf = ({ config, drag, results }: Pick<Session, 'config' | 'drag' | 'results'>): Duel => {
  const [a, b] = config.entries;
  const first = results()[0];
  if (!a || !b || !drag || !first) throw new Error('not a pass');
  return { entries: [a, b], slips: [{ ...drag.lanes[0] }, { ...drag.lanes[1] }], winner: first.index === 0 ? 0 : 1 };
};

/** The pass of two others, driven out of sight. */
const elsewhere = (config: SessionConfig, track: Track): Duel => {
  const session = createDragSession(config, createEventBus(), null, track);
  while (session.phase !== 'finished') session.step(FIXED_DT);
  return duelOf(session);
};

/** Books the player's pass and has the rest of the round driven. */
export const afterPass = (evening: Evening, session: Session): Evening => {
  const own = mine(evening);
  const duels = Array.from({ length: pairs(evening) }, (_, n): Duel =>
    n === own ? duelOf(session) : elsewhere({ ...session.config, entries: pairOf(evening, n), seed: passSeed(evening, n) }, session.track),
  );
  const drivers = duels.map((d) => d.entries[d.winner]);
  return { ...evening, drivers, rounds: [...evening.rounds, duels], ended: !drivers.some(isPlayer) ? 'out' : drivers.length === 1 ? 'won' : null };
};

/** What the evening has paid so far: nothing for the first round, and once it is over. */
export const purseOf = ({ company, rounds, ended }: Evening): number => (ended === 'won' ? company.purse[2] : ended === 'out' && rounds.length > 1 ? (company.purse[rounds.length === 3 ? 1 : 0]) : 0);
