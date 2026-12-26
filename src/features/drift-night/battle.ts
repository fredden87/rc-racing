import type { CarLook } from '@/features/cars';
import { defaultSetup, DRIFTER } from '@/features/cars';
import type { EntryConfig, SessionConfig } from '@/features/race';
import type { TimeOfDay } from '@/features/tracks';
import { DRIFT_COURSE } from '@/features/tracks';

/** Laps of one run of a battle. All of them count. */
export const TWIN_LAPS = 2;

/** Somebody of the club who can be met in a twin battle. */
export interface Rival {
  readonly name: string;
  /** What is said about them. */
  readonly known: string;
  /** 0..1, as the pilots of the race slice take it. */
  readonly skill: number;
  readonly look: CarLook;
  /** Credits for beating them the first time. */
  readonly purse: number;
}

const paint = (base: string, accent: string, trim: string, number: number, mask: CarLook['mask']): CarLook => ({ livery: DRIFTER.liveries[0]?.id ?? '', custom: { base, accent, trim }, number, mask: mask ?? null, lights: true });

/** From the easiest to the hardest: whoever beats one gets to meet the next. */
export const RIVALS: readonly Rival[] = [
  { name: 'Gus Okoro', known: 'Wide, loud and rarely where the car was meant to be', skill: 0.05, look: paint('#e0b21f', '#20262e', '#f4efe2', 31, 'stripes'), purse: 60 },
  { name: 'Felix Brandt', known: 'Fine in front, less so behind somebody', skill: 0.4, look: paint('#1f7a6d', '#f3ece0', '#f2a33a', 18, 'bolt'), purse: 100 },
  { name: 'Ines Calder', known: 'Never spins and never lifts', skill: 0.65, look: paint('#b3262e', '#f3f0ea', '#20262e', 64, 'sweep'), purse: 160 },
  { name: 'Teo Marsh', known: 'Hangs on your bumper from the first bend', skill: 0.85, look: paint('#20262e', '#e4572e', '#cfd6da', 9, 'stripes'), purse: 240 },
  { name: 'Hana Sorel', known: 'Holds the best lap of the club', skill: 0.96, look: paint('#ece8df', '#d6457a', '#2a3350', 1, 'sweep'), purse: 380 },
];

/** The car lent to a friend: nobody may take one for the other in the smoke. */
const FRIEND_LOOK = paint('#e9e4d8', '#1f7a6d', '#20262e', 2, 'bolt');

/** One run: what each of the two got, and who was in front. */
export interface TwinScore {
  readonly leads: boolean;
  readonly mine: number;
  readonly theirs: number;
}

/** Two runs with the places swapped, and two more for as long as it is level. Never changed in place. */
export interface Battle {
  /** Index in `RIVALS`, or a second person at the same machine. */
  readonly rival: number | 'friend';
  readonly time: TimeOfDay;
  readonly seed: number;
  /** Whether the player leads the first run: the better lap on the card goes in front. */
  readonly first: boolean;
  readonly runs: readonly TwinScore[];
}

export const openBattle = (rival: Battle['rival'], time: TimeOfDay, seed: number, first: boolean): Battle => ({ rival, time, seed, first, runs: [] });

/** Who is who in a battle: the player first. */
export const namesIn = ({ rival }: Pick<Battle, 'rival'>): readonly [string, string] => (rival === 'friend' ? ['Player 1', 'Player 2'] : ['You', RIVALS[rival]?.name ?? '']);

export const totals = (battle: Battle): { readonly mine: number; readonly theirs: number } => ({
  mine: battle.runs.reduce((sum, r) => sum + r.mine, 0),
  theirs: battle.runs.reduce((sum, r) => sum + r.theirs, 0),
});

/** Null while there is a run to come. */
export const outcome = (battle: Battle): 'won' | 'lost' | null => {
  const { mine, theirs } = totals(battle);
  if (battle.runs.length < 2 || battle.runs.length % 2 === 1 || mine === theirs) return null;
  return mine > theirs ? 'won' : 'lost';
};

/** Whether the player leads the run that comes next. */
export const leadsNext = (battle: Battle): boolean => (battle.runs.length % 2 === 0) === battle.first;

export const withRun = (battle: Battle, mine: number, theirs: number): Battle => ({ ...battle, runs: [...battle.runs, { leads: leadsNext(battle), mine, theirs }] });

/** The next run, or null when it is decided. */
export const battleRun = (battle: Battle, number: number): SessionConfig | null => {
  const rival = battle.rival === 'friend' ? null : RIVALS[battle.rival];
  if (rival === undefined || outcome(battle)) return null;
  const [me, other] = namesIn(battle);
  const base = { carId: DRIFTER.id, power: 'electric' as const, setup: defaultSetup(DRIFTER) };
  const you: EntryConfig = { ...base, name: me, driver: 'player', look: { livery: DRIFTER.liveries[0]?.id ?? '', custom: null, number, lights: true }, skill: 0 };
  const look: CarLook = rival?.look ?? FRIEND_LOOK;
  // Two cars with one number would confuse the judges.
  const them: EntryConfig = { ...base, name: other, driver: rival ? 'ai' : 'guest', look: look.number === number ? { ...look, number: (number + 50) % 100 } : look, skill: rival?.skill ?? 0 };
  return {
    mode: 'drift',
    title: 'Twin battle',
    trackId: DRIFT_COURSE.id,
    time: battle.time,
    limit: { kind: 'laps', laps: TWIN_LAPS },
    start: 'grid',
    difficulty: 'easy',
    seed: battle.seed + battle.runs.length,
    assists: { steering: 0, stability: 0 },
    entries: leadsNext(battle) ? [you, them] : [them, you],
  };
};
