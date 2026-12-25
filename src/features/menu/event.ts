/** Turns what the player picked on the setup screen into sessions. No DOM here. */
import { formatTime } from '@/shared';
import type { Difficulty } from '@/features/ai-drivers';
import { carById, CARS, defaultSetup, powertrainSpec, ruggedGrip } from '@/features/cars';
import type { CarLook, CarSetup } from '@/features/cars';
import type { PowerType } from '@/features/powertrain';
import type { EntryConfig, RaceLimit, ResultRow, SessionConfig } from '@/features/race';
import { bestTire, createField, gridFromResults } from '@/features/race';
import type { TireId, Weather } from '@/features/surfaces';
import { surfaceIndex, tireGrip, TIRES } from '@/features/surfaces';
import type { TimeOfDay, TrackDef } from '@/features/tracks';
import { trackById, weathersOf } from '@/features/tracks';
import type { ClubNight } from './club-night';

export type EventMode = 'quick' | 'trial' | 'practice';

const LENGTHS = ['2m', '5m', '10m', 'short', 'normal', 'long'] as const;
/** Minutes plus the last lap, or one of the track's lap counts. */
export type Length = (typeof LENGTHS)[number];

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
  /** A staggered qualifying heat before the main. */
  readonly heat: boolean;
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
  heat: false,
  openClass: false,
};

export const HEAT_SECONDS = 120;
/** A rough race pace, the same the AI plans with. */
const PACE = 6.5;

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
    weather: oneOf(d['weather'], ['dry', 'wet'], DEFAULT_CHOICES.weather),
    length: oneOf(d['length'], LENGTHS, DEFAULT_CHOICES.length),
    opponents: typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < GRID ? n : DEFAULT_CHOICES.opponents,
    guest: oneOf(d['guest'], ['none', 'electric', 'nitro'], DEFAULT_CHOICES.guest),
    guestCar: CARS.some((c) => c.id === d['guestCar']) ? (d['guestCar'] as string) : DEFAULT_CHOICES.guestCar,
    difficulty: oneOf(d['difficulty'], ['easy', 'medium', 'hard'], DEFAULT_CHOICES.difficulty),
    heat: d['heat'] === true,
    openClass: d['openClass'] === true,
  };
};

/** The weather chosen, as far as this track and this kind of event can have it: the lap board counts dry laps only. */
export const weatherFor = (mode: EventMode, track: TrackDef, wanted: Weather): Weather => (mode !== 'trial' && weathersOf(track).includes(wanted) ? wanted : 'dry');

export const raceLimit = (track: TrackDef, length: Length): RaceLimit => {
  if (length === 'short' || length === 'normal' || length === 'long') return { kind: 'laps', laps: track.laps[length] };
  return { kind: 'time', seconds: Number.parseInt(length, 10) * 60 };
};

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

const fieldFor = (track: TrackDef, choices: Choices, ride: Ride, seed: number, weather: Weather): EntryConfig[] => {
  const range = opponentRange(choices.guest);
  const opponents = Math.min(range.at(-1) ?? 1, Math.max(range[0] ?? 1, choices.opponents));
  const me = playerEntry(ride);
  const field = createField(track, me, opponents, seed, { openClass: choices.openClass, lots: true, weather });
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
  const main: SessionConfig = {
    ...base,
    limit: raceLimit(track, choices.length),
    start: 'grid',
    difficulty: choices.difficulty,
    entries: fieldFor(track, choices, ride, seed, weather),
  };
  if (!choices.heat) return { first: main, main: null };
  return { first: { ...main, limit: { kind: 'time', seconds: HEAT_SECONDS }, start: 'staggered' }, main };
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

/** How hard each field drives, as a share of what the medium one takes out of a tank or pack. */
const EFFORT: Readonly<Record<Difficulty, { readonly nitro: number; readonly electric: number }>> = {
  easy: { nitro: 0.82, electric: 0.68 },
  medium: { nitro: 1, electric: 1 },
  hard: { nitro: 1.17, electric: 1.29 },
};

/** Grip of the tyres that are on over the lap, next to the car's own set in the dry: a quicker car takes more out of its pack. */
const traction = ({ setup, carId }: Ride, track: TrackDef, weather: Weather): number => {
  const over = (id: TireId, w: Weather): number => {
    const tire = TIRES.find((t) => t.id === id);
    return tire ? track.nodes.reduce((sum, n) => sum + tireGrip(tire, n.surface ?? track.surface, w), 0) : 1;
  };
  return over(setup.tire, weather) / over(carById(carId).defaultTire, 'dry');
};

/** Seconds a full tank or pack lasts here at the pace of the best of a field. Measured with the AI, see the test. */
export const runtime = (ride: Ride, track: TrackDef, pace: Difficulty, weather: Weather = 'dry'): number => {
  const spec = powertrainSpec(carById(ride.carId), ride.power, ride.setup);
  const effort = EFFORT[pace][ride.power];
  // A car that keeps its grip in the ruts is quicker there, and pays for it.
  const rugged = ruggedGrip(carById(ride.carId));
  const pull = track.nodes.reduce((sum, n) => sum + (rugged[surfaceIndex(n.surface ?? track.surface)] ?? 1), 0) / track.nodes.length;
  const hold = traction(ride, track, weather);
  // An engine drinks for turning over too, so the ground matters less to it.
  if (spec.type === 'nitro') return 4.48 / (spec.burn * effort * pull * track.draw ** 0.35 * hold ** 0.25);
  // A third cell stretches less than its share: the trucks that carry it are heavy.
  return (5.2 * spec.capacity * spec.cells ** 0.6) / (spec.maxCurrent * effort * pull ** 1.5 * track.draw * hold ** 0.9);
};

/** Seconds a race takes at the pace of a field. A session without an end is driven lap by lap. */
const raceSeconds = (track: TrackDef, limit: RaceLimit): number => {
  if (limit.kind === 'open') return 0;
  const lap =
    track.nodes.reduce((sum, a, i) => {
      const b = track.nodes[(i + 1) % track.nodes.length] ?? a;
      return sum + Math.hypot(b.x - a.x, b.z - a.z);
    }, 0) / PACE;
  return limit.kind === 'time' ? limit.seconds + lap / 2 : limit.laps * lap;
};

/** How far to go with timing or needle, 0..1: heat takes a few minutes to catch up with a greedy motor. */
export const bestTune = (track: TrackDef, limit: RaceLimit): 0 | 0.5 | 1 => {
  const seconds = raceSeconds(track, limit);
  return seconds < 200 ? 1 : seconds < 400 ? 0.5 : 0;
};

/** Stops to plan for in a race at the pace of a field. */
export const expectedStops = (ride: Ride, track: TrackDef, limit: RaceLimit, pace: Difficulty, weather: Weather = 'dry'): number => {
  if (limit.kind === 'open') return 0;
  return Math.max(0, Math.ceil(raceSeconds(track, limit) / (runtime(ride, track, pace, weather) * 0.95)) - 1);
};

/**
 * The time column of a result sheet, as laps and time are printed at a race: the first car on each number of laps
 * shows its time, the cars behind it on the same laps their gap to it. A car still out when the race closed has none. `rows` is the sheet in order.
 */
export const gapText = (row: ResultRow, rows: readonly ResultRow[]): string => {
  const down = (rows[0]?.laps ?? row.laps) - row.laps;
  if (row.time === null) return down > 0 ? `+${down} ${down === 1 ? 'lap' : 'laps'}` : row.laps > 0 ? 'No flag' : 'DNF';
  const lead = rows.find((r) => r.laps === row.laps && r.time !== null) ?? row;
  if (lead.index === row.index || lead.time === null) return formatTime(row.time);
  // Staggered heats and penalties can put a quicker clock behind: keep the sign.
  const gap = row.time - lead.time;
  return `${gap < 0 ? '-' : '+'}${Math.abs(gap).toFixed(3)}`;
};
