/** Turns what the player picked on the setup screen into sessions. No DOM here. */
import { formatTime } from '@/shared';
import type { Difficulty } from '@/features/ai-drivers';
import { carById, CARS, defaultSetup } from '@/features/cars';
import type { CarLook, CarSetup } from '@/features/cars';
import type { PowerType } from '@/features/powertrain';
import type { EntryConfig, RaceLimit, ResultRow, SessionConfig } from '@/features/race';
import { bestTire, createField, gridFromResults, teamUp } from '@/features/race';
import type { TireId, Weather } from '@/features/surfaces';
import { beforeTheChange, WEATHER_KINDS } from '@/features/surfaces';
import type { TimeOfDay, TrackDef } from '@/features/tracks';
import { DRAG_STRIP, JUMP_YARD, snows, trackById, weathersOf } from '@/features/tracks';
import type { ClubNight } from './club-night';
import type { Rung } from './ladder';
import { MOVE_UP, RUNGS } from './ladder';

export type EventMode = 'quick' | 'trial' | 'practice';

const LENGTHS = ['2m', '5m', '10m', 'short', 'normal', 'long'] as const;
/** Minutes plus the last lap, or one of the track's lap counts. */
export type Length = (typeof LENGTHS)[number];

const FORMATS = ['main', 'heat', 'ladder', 'handicap', 'knockout', 'teams'] as const;
/** One race, a staggered qualifying heat before it, the lower mains first with the way up to be raced for, a handicap, or a race in which the last car goes every lap. */
export type Format = (typeof FORMATS)[number];

/** What a second person at the same screen drives, if there is one. */
export type Guest = 'none' | PowerType;
/** Cars that fit on the grid. */
const GRID = 6;

export interface Choices {
  readonly trackId: string;
  readonly time: TimeOfDay;
  readonly weather: Weather;
  readonly length: Length;
  readonly opponents: number;
  readonly guest: Guest;
  /** The model the second person drives, null for the same as the player's. */
  readonly guestCar: string | null;
  readonly difficulty: Difficulty;
  readonly format: Format;
  readonly openClass: boolean;
}

export const DEFAULT_CHOICES: Choices = {
  trackId: 'foxhole',
  time: 'morning',
  weather: 'dry',
  length: '2m',
  opponents: 5,
  guest: 'none',
  guestCar: null,
  difficulty: 'easy',
  format: 'main',
  openClass: false,
};

export const HEAT_SECONDS = 120;

const oneOf = <T extends string>(value: unknown, options: readonly T[], fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback;

/** Reads saved choices field by field. Throws only when there is nothing to read. */
export const parseChoices = (data: unknown): Choices => {
  if (typeof data !== 'object' || data === null) throw new Error('choices must be an object');
  const d = data as Record<string, unknown>;
  const n = d['opponents'];
  return {
    trackId: typeof d['trackId'] === 'string' && d['trackId'].length < 64 ? d['trackId'] : DEFAULT_CHOICES.trackId,
    time: oneOf(d['time'], ['morning', 'noon', 'dusk', 'night'], DEFAULT_CHOICES.time),
    weather: oneOf(d['weather'], WEATHER_KINDS, DEFAULT_CHOICES.weather),
    length: oneOf(d['length'], LENGTHS, DEFAULT_CHOICES.length),
    opponents: typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < GRID ? n : DEFAULT_CHOICES.opponents,
    guest: oneOf(d['guest'], ['none', 'electric', 'nitro'], DEFAULT_CHOICES.guest),
    guestCar: CARS.some((c) => c.id === d['guestCar']) ? (d['guestCar'] as string) : DEFAULT_CHOICES.guestCar,
    difficulty: oneOf(d['difficulty'], ['easy', 'medium', 'hard'], DEFAULT_CHOICES.difficulty),
    // Saves from before there were lower mains only knew a heat or none.
    format: d['heat'] === true ? 'heat' : oneOf(d['format'], FORMATS, DEFAULT_CHOICES.format),
    openClass: d['openClass'] === true,
  };
};

/** The format chosen, as far as it goes: only one of two friends could move up, so they race one main. */
export const formatFor = (choices: Pick<Choices, 'format' | 'guest'>): Format => (choices.format === 'ladder' && choices.guest !== 'none' ? 'main' : choices.format);

/** What the menus call the state of a track. */
const WEATHERS: Readonly<Record<Weather, string>> = { dry: 'Dry', wet: 'After rain', drying: 'Drying', shower: 'Shower' };
export const weatherName = (track: TrackDef, weather: Weather): string => (weather === 'shower' && snows(track) ? 'Snowfall' : WEATHERS[weather]);
export const weatherOptions = (track: TrackDef): { readonly value: Weather; readonly label: string }[] => weathersOf(track).map((value) => ({ value, label: weatherName(track, value) }));

/** The weather chosen, as far as this track and this kind of event can have it: the lap board counts dry laps only. */
export const weatherFor = (mode: EventMode, track: TrackDef, wanted: Weather): Weather => (mode !== 'trial' && weathersOf(track).includes(wanted) ? wanted : 'dry');

export const raceLimit = (track: TrackDef, length: Length): RaceLimit => {
  if (length === 'short' || length === 'normal' || length === 'long') return { kind: 'laps', laps: track.laps[length] };
  return { kind: 'time', seconds: Number.parseInt(length, 10) * 60 };
};

/** How many club members line up: two people alone make a race, one needs somebody to beat. */
export const opponentsOf = ({ guest, opponents, format }: Pick<Choices, 'guest' | 'opponents' | 'format'>): number => {
  const range = opponentRange(guest);
  // Teams of two need an even grid, and three of them make a race.
  if (format === 'teams') return range.at(-1) ?? 1;
  return Math.min(range.at(-1) ?? 1, Math.max(range[0] ?? 1, opponents));
};

/** How long the race chosen is. A knockout has a lap for each car in it. */
export const limitFor = (track: TrackDef, choices: Choices): RaceLimit =>
  formatFor(choices) === 'knockout' ? { kind: 'laps', laps: opponentsOf(choices) + (choices.guest === 'none' ? 1 : 2) } : raceLimit(track, choices.length);

export interface Ride {
  readonly carId: string;
  readonly power: PowerType;
  readonly setup: CarSetup;
  readonly look: CarLook;
}

export const playerEntry = (ride: Ride): EntryConfig => ({
  name: 'You',
  driver: 'player',
  carId: ride.carId,
  power: ride.power,
  setup: ride.setup,
  look: ride.look,
  skill: 0,
});

/** The friend's car, lent by the club: never in the colours of the player's when both drive the same, on the tyres a club member would fit. */
const guestEntry = (ride: Ride, carId: string, power: PowerType, tire: TireId): EntryConfig => {
  const spec = carById(carId);
  const livery = spec.liveries.find((l) => l.id !== ride.look.livery) ?? spec.liveries[0];
  return {
    ...playerEntry(ride),
    name: 'Player 2',
    driver: 'guest',
    carId,
    power,
    setup: { ...defaultSetup(spec), tire },
    look: { livery: livery?.id ?? ride.look.livery, custom: null, number: ride.look.number === 2 ? 1 : 2 },
  };
};

/** How many club members can race: two people alone make a race, one needs somebody to beat. */
export const opponentRange = (guest: Guest): readonly number[] => (guest === 'none' ? [1, 2, 3, 4, 5] : [0, 1, 2, 3, 4]);

const twoOf = (choices: Choices, power: PowerType, ride: Ride, tire: TireId): EntryConfig[] => [
  { ...playerEntry(ride), name: 'Player 1' },
  guestEntry(ride, choices.guestCar ?? ride.carId, power, tire),
];

/** Who goes into the jump yard: the player, and the friend if there is one. */
export const yardEntries = (choices: Choices, ride: Ride): EntryConfig[] =>
  choices.guest === 'none' ? [playerEntry(ride)] : twoOf(choices, choices.guest, ride, bestTire(JUMP_YARD, 'dry'));

/** Two friends on the drag strip. */
export const stripEntries = (choices: Choices, ride: Ride): EntryConfig[] => twoOf(choices, choices.guest === 'none' ? 'electric' : choices.guest, ride, bestTire(DRAG_STRIP, 'dry'));

const fieldFor = (track: TrackDef, choices: Choices, ride: Ride, seed: number, weather: Weather): EntryConfig[] => {
  const me = playerEntry(ride);
  const field = createField(track, me, opponentsOf(choices), seed, { openClass: choices.openClass, lots: true, weather, tuned: { limit: limitFor(track, choices), difficulty: choices.difficulty } });
  if (choices.guest === 'none') return field;
  // The two start side by side at the back; the seed says who of them is ahead.
  const pair = twoOf(choices, choices.guest, ride, bestTire(track, weather));
  return [...field.slice(0, -1), ...(seed % 2 === 0 ? pair : pair.reverse())];
};

export interface EventPlan {
  /** What to start now. */
  readonly first: SessionConfig;
  /** The main waiting for the heat's grid, when `first` is a heat. */
  readonly main: SessionConfig | null;
  /** The mains above `first`, from the bottom up, each open to those who move up. */
  readonly ladder?: readonly SessionConfig[];
  /** `first` is a handicap: whoever starts it works out the gaps, fresh every time. */
  readonly handicap?: boolean;
  /** The club night this is, for its purse. */
  readonly club?: ClubNight;
}

export const planEvent = (
  mode: EventMode,
  choices: Choices,
  ride: Ride,
  assists: SessionConfig['assists'],
  seed: number,
): EventPlan => {
  const track = trackById(choices.trackId);
  const weather = weatherFor(mode, track, choices.weather);
  const base = {
    mode,
    trackId: track.id,
    time: track.times.includes(choices.time) ? choices.time : (track.times[0] ?? 'noon'),
    weather,
    seed,
    assists,
  };
  // Time trial and practice: an open track, for the player alone or for practice with a friend. The lap board is for one.
  if (mode !== 'quick') {
    const entries = mode === 'practice' && choices.guest !== 'none' ? twoOf(choices, choices.guest, ride, bestTire(track, weather)) : [playerEntry(ride)];
    return { first: { ...base, limit: { kind: 'open' }, start: 'grid', difficulty: 'medium', entries }, main: null };
  }
  const format = formatFor(choices);
  if (format === 'ladder') {
    const limit = raceLimit(track, choices.length);
    // The first main is full. The others keep two places at the back for those who come up.
    const mains = RUNGS.map(({ name, roster, difficulty }: Rung, i): SessionConfig => {
      const field = { openClass: choices.openClass, lots: true, weather, roster, tuned: { limit, difficulty } };
      return { ...base, title: name, limit, start: 'grid', difficulty, entries: createField(track, playerEntry(ride), GRID - 1 - (i > 0 ? MOVE_UP - 1 : 0), seed, field) };
    });
    const [first, ...ladder] = mains;
    if (first) return { first, main: null, ladder };
  }
  const main: SessionConfig = {
    ...base,
    limit: limitFor(track, choices),
    start: 'grid',
    difficulty: choices.difficulty,
    entries: fieldFor(track, choices, ride, seed, weather),
  };
  if (format === 'main') return { first: main, main: null };
  if (format === 'knockout') return { first: { ...main, title: 'Last one out', knockout: true }, main: null };
  if (format === 'teams') return { first: { ...main, title: 'Team race', ...teamUp(main.entries, seed) }, main: null };
  if (format === 'handicap') return { first: { ...main, title: 'Handicap' }, main: null, handicap: true };
  // The weather turns in the main.
  return { first: { ...main, weather: beforeTheChange(weather), limit: { kind: 'time', seconds: HEAT_SECONDS }, start: 'staggered' }, main };
};

/** The main with the grid the heat earned. */
export const mainAfter = (heat: SessionConfig, results: readonly ResultRow[], main: SessionConfig): SessionConfig => ({
  ...main,
  entries: gridFromResults(heat.entries, results),
});

const FIELDS: readonly Difficulty[] = ['easy', 'medium', 'hard'];
/** This much slower round a lap than the middle of the field is no race. */
const OUTPACED = 1.1;

/** Whether the player laps so much slower than the middle of the field that there was nobody to race. */
export const outpaced = (results: readonly ResultRow[]): boolean => {
  const me = results.find((r) => r.isPlayer);
  const laps = results.flatMap((r) => (r.isPlayer || r.bestLap === null ? [] : [r.bestLap])).sort((a, b) => a - b);
  const middle = laps[laps.length >> 1];
  return me !== undefined && middle !== undefined && (me.bestLap ?? Infinity) > middle * OUTPACED;
};

/** Another field that would race the player closer than this one did, or null when it fits. */
export const betterField = (raced: Difficulty, results: readonly ResultRow[]): Difficulty | null => {
  const me = results.find((r) => r.isPlayer);
  const rivals = results.filter((r) => !r.isPlayer);
  if (!me || rivals.length === 0) return null;
  const at = FIELDS.indexOf(raced);
  if (me.place === 1 && me.time !== null) return FIELDS[at + 1] ?? null;
  return outpaced(results) ? (FIELDS[at - 1] ?? null) : null;
};

/**
 * The time column of a result sheet, as laps and time are printed at a race: the first car on each number of laps
 * shows its time, the cars behind it on the same laps their gap to it. A car still out when the race closed has none. `rows` is the sheet in order.
 */
export const gapText = (row: ResultRow, rows: readonly ResultRow[]): string => {
  if (row.out !== undefined) return `Out, lap ${row.out}`;
  const down = (rows[0]?.laps ?? row.laps) - row.laps;
  if (row.time === null) return down > 0 ? `+${down} ${down === 1 ? 'lap' : 'laps'}` : row.laps > 0 ? 'No flag' : 'DNF';
  const lead = rows.find((r) => r.laps === row.laps && r.time !== null) ?? row;
  if (lead.index === row.index || lead.time === null) return formatTime(row.time);
  // Staggered heats and penalties can put a quicker clock behind: keep the sign.
  const gap = row.time - lead.time;
  return `${gap < 0 ? '-' : '+'}${Math.abs(gap).toFixed(3)}`;
};
