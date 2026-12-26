import type { BrandId } from '@/shared';
import { clamp01, createRng } from '@/shared';
import type { Difficulty, Habit } from '@/features/ai-drivers';
import type { CarSpec } from '@/features/cars';
import { CARS, carById, defaultSetup, isRoadCar, RIMS, setupGrip } from '@/features/cars';
import type { Tire, TireId, Weather } from '@/features/surfaces';
import { surfaceIndex, tireById, tireGrip, TIRES } from '@/features/surfaces';
import type { TrackDef } from '@/features/tracks';
import { baseOf } from '@/features/tracks';
import { tunedFor } from './forecast';
import type { EntryConfig, RaceLimit, ResultRow } from './types';

interface Driver {
  readonly name: string;
  readonly number: number;
  readonly skill: number;
  readonly habit: Habit;
  readonly home: string | null;
  /** Whose stickers they race with, on whatever car. */
  readonly sponsor?: BrandId;
  readonly paint: { readonly base: string; readonly accent: string; readonly trim: string };
}

/** What people at the club say about them, and what to do about it. */
export const HABITS: Readonly<Record<Habit, string>> = {
  wall: 'Closes the door: try the outside',
  diver: 'Dives in late, now and then too late',
  steady: 'Hardly ever puts a wheel wrong',
  wild: 'Quick, until the next mistake',
  starter: 'First away when the tone goes',
};

/** The regulars of every club race: how good they are anywhere, the track they grew up on and the colours they paint every car in. */
export const DRIVERS = [
  { name: 'Juno Park', number: 14, skill: 0.62, habit: 'wall', home: 'foxhole', sponsor: 'kilowatt', paint: { base: '#f0bf1a', accent: '#1d2a44', trim: '#f7f3ea' } },
  { name: 'Teo Marsh', number: 3, skill: 0.6, habit: 'diver', home: 'boxwood', sponsor: 'slidewell', paint: { base: '#2277d8', accent: '#f7f3ea', trim: '#10203a' } },
  { name: 'Ines Calder', number: 88, skill: 0.58, habit: 'steady', home: 'saltpan', sponsor: 'owl', paint: { base: '#efebe2', accent: '#c4283a', trim: '#22262c' } },
  { name: 'Bo Lindqvist', number: 41, skill: 0.56, habit: 'wild', home: 'backyard', sponsor: 'mudlark', paint: { base: '#37a04e', accent: '#f3e2b0', trim: '#14301c' } },
  { name: 'Priya Dass', number: 27, skill: 0.54, habit: 'starter', home: 'lanternfield', sponsor: 'parrot', paint: { base: '#c23a8f', accent: '#bfe9ea', trim: '#2a1430' } },
] as const satisfies readonly Driver[];

/** Who else turns up at a big meeting, to race in the lower mains. */
const NEWCOMERS: readonly Driver[] = [
  { name: 'Mika Aalto', number: 52, skill: 0.62, habit: 'wild', home: null, paint: { base: '#e8652b', accent: '#1b2733', trim: '#f4efe4' } },
  { name: 'Rosa Trevino', number: 19, skill: 0.6, habit: 'wall', home: null, sponsor: 'orchard', paint: { base: '#6a4bc4', accent: '#f2c84b', trim: '#1c1636' } },
  { name: 'Owen Pike', number: 73, skill: 0.58, habit: 'diver', home: null, paint: { base: '#2f3b46', accent: '#8fd14f', trim: '#e9e6dd' } },
  { name: 'Hana Sorel', number: 35, skill: 0.56, habit: 'steady', home: null, sponsor: 'slidewell', paint: { base: '#48b8c4', accent: '#f7f3ea', trim: '#12343a' } },
  { name: 'Gus Okoro', number: 66, skill: 0.54, habit: 'starter', home: null, sponsor: 'mudlark', paint: { base: '#d8c39a', accent: '#8a2f2a', trim: '#2b2018' } },
];
const MEMBERS: readonly Driver[] = [
  { name: 'Lena Voss', number: 22, skill: 0.62, habit: 'diver', home: null, sponsor: 'parrot', paint: { base: '#b8262f', accent: '#f3eee2', trim: '#1a1d22' } },
  { name: 'Sam Achterberg', number: 57, skill: 0.6, habit: 'starter', home: null, paint: { base: '#1f8a80', accent: '#f0a52b', trim: '#0f2b2b' } },
  { name: 'Nadia Quill', number: 9, skill: 0.58, habit: 'wall', home: null, sponsor: 'orchard', paint: { base: '#f2f0ea', accent: '#2b5fc2', trim: '#20262e' } },
  { name: 'Felix Brandt', number: 31, skill: 0.56, habit: 'wild', home: null, paint: { base: '#9cc43a', accent: '#23313d', trim: '#f4f1e6' } },
  { name: 'Cora Ives', number: 80, skill: 0.54, habit: 'steady', home: null, sponsor: 'owl', paint: { base: '#e58aa5', accent: '#3a2140', trim: '#f8f0ee' } },
];

/** Whose names are on the entry list. */
export type Roster = 'newcomers' | 'members' | 'regulars';
const ROSTERS: Readonly<Record<Roster, readonly Driver[]>> = { newcomers: NEWCOMERS, members: MEMBERS, regulars: DRIVERS };

/** What knowing every bump of a track is worth, and how far a good or a bad day goes. */
const HOME = 0.14;
const FORM = 0.22;

/** The regular who knows this track best. */
export const localAt = (trackId: string): string | null => DRIVERS.find((d) => d.home === baseOf(trackId))?.name ?? null;

/** One form per driver, event and track: the same in the heat and the main, another at the next round. */
const formOf = (drivers: readonly Driver[], track: TrackDef, seed: number): number[] => {
  let mixed = seed;
  for (let i = 0; i < track.id.length; i++) mixed = (Math.imul(mixed, 31) + track.id.charCodeAt(i)) >>> 0;
  const rng = createRng(mixed);
  return drivers.map((d) => clamp01(d.skill + (d.home === baseOf(track.id) ? HOME : 0) + rng.range(-FORM, FORM)));
};

/** Whether a car can race here at all: road cars only run on smooth ground. */
export const suits = (spec: CarSpec, track: TrackDef): boolean =>
  !isRoadCar(spec) || track.surface === 'asphalt' || track.surface === 'carpet';

/** Who races and who stands where when no heat decides it: drawn from a hat, as a club does. */
const drawLots = (drivers: readonly Driver[], seed: number): number[] => {
  const rng = createRng(seed ^ 0x5bd1e995);
  const lots = drivers.map(() => rng.next());
  return drivers.map((_, i) => i).sort((a, b) => (lots[a] ?? 0) - (lots[b] ?? 0));
};

interface FieldOptions {
  /** Where the rivals come from: the regulars unless it says otherwise. */
  readonly roster?: Roster;
  /** Cars of every class instead of the player's own. */
  readonly openClass?: boolean;
  /** The cars an event is open to, shared out among the rivals: each keeps theirs as long as the seed stays. */
  readonly cars?: readonly string[];
  /** Draw the rivals and their order; otherwise they come in the order of their list. */
  readonly lots?: boolean;
  /** The race they set their motors up for, and how far this field goes with that. Without it they race the kit. */
  readonly tuned?: { readonly limit: RaceLimit; readonly difficulty: Difficulty };
  /** Rivals mount the tyres for it. */
  readonly weather?: Weather;
}

/**
 * Opponents, half of them nitro. A class race gives everyone the player's kind of car, as at a real
 * meeting; an open class mixes whatever suits the track. The player starts last.
 */
export const createField = (
  track: TrackDef,
  player: EntryConfig | null,
  opponents: number,
  seed: number,
  { openClass = false, cars, lots = false, weather = 'dry', tuned, roster = 'regulars' }: FieldOptions = {},
): EntryConfig[] => {
  const drivers = ROSTERS[roster];
  const rng = createRng(seed);
  const pool = CARS.filter((c) => suits(c, track));
  const mine = player ? carById(player.carId) : null;
  const form = formOf(drivers, track, seed);
  const order = lots ? drawLots(drivers, seed) : drivers.map((_, i) => i);
  const field = order.slice(0, opponents).map((who, i): EntryConfig => {
    const d = drivers[who] as Driver;
    const shared = cars && cars[(who + seed) % cars.length];
    const spec = shared ? carById(shared) : mine && !openClass ? mine : rng.pick(pool);
    const power = (i + seed) % 2 === 0 ? 'electric' : 'nitro';
    const setup = { ...defaultSetup(spec), tire: bestTire(track, weather) };
    return {
      name: d.name,
      driver: 'ai',
      carId: spec.id,
      power,
      setup: tuned ? tunedFor({ carId: spec.id, power, setup }, track, tuned.limit, tuned.difficulty, weather) : setup,
      look: { livery: rng.pick(spec.liveries).id, custom: d.paint, number: d.number, sponsor: d.sponsor ?? null, rims: RIMS[d.number % (RIMS.length + 1)]?.id ?? null, lights: d.number % 2 === 0 },
      skill: form[who] ?? d.skill,
      habit: d.habit,
    };
  });
  return player ? [...field, player] : field;
};

const lapGrip = (tire: Tire, track: TrackDef, weather: Weather | number): number => track.nodes.reduce((sum, n) => sum + tireGrip(tire, n.surface ?? track.surface, weather), 0);

/** A set has to bring this much more grip to be worth the time in the box, and has to last this many seconds. */
const WORTH = 1.03;
const LASTS = 45;

/** What the crew puts on at a stop: null to leave the tyres that are on. `wetness` is what lies on the track over the rest of the race. */
export const freshTire = (track: TrackDef, on: TireId, wetness: number, secondsLeft: number): TireId | null => {
  if (secondsLeft < LASTS) return null;
  const best = bestTire(track, wetness);
  return best !== on && lapGrip(tireById(best), track, wetness) > lapGrip(tireById(on), track, wetness) * WORTH ? best : null;
};

/** The compound an experienced driver would mount here: the most grip over the whole lap, whatever the car. */
export const bestTire = (track: TrackDef, weather: Weather | number = 'dry'): TireId => {
  const gripOf = (tire: Tire): number => lapGrip(tire, track, weather);
  return TIRES.reduce((a, b) => (gripOf(b) > gripOf(a) ? b : a)).id;
};

const CHASSIS = [
  { name: 'Kit springs and height', stiffness: 0, rideHeight: 0 },
  { name: 'Stiff and low', stiffness: 0.6, rideHeight: -0.6 },
  { name: 'Soft and high', stiffness: -0.6, rideHeight: 0.6 },
] as const;

/** What springs and ride height to choose here: another than the kit only if it brings a full percent of grip. */
export const bestChassis = (track: TrackDef): (typeof CHASSIS)[number]['name'] => {
  const worth = CHASSIS.map(({ stiffness, rideHeight }, i) => {
    const grip = setupGrip({ stiffness, rideHeight });
    const mean = track.nodes.reduce((sum, n) => sum + (grip[surfaceIndex(n.surface ?? track.surface)] ?? 1), 0) / track.nodes.length;
    return i === 0 ? mean + 0.01 : mean;
  });
  return CHASSIS[worth.indexOf(Math.max(...worth))]?.name ?? CHASSIS[0].name;
};

/** The grid a qualifying result earns: fastest first. */
export const gridFromResults = (entries: readonly EntryConfig[], results: readonly ResultRow[]): EntryConfig[] =>
  [...results]
    .sort((a, b) => a.place - b.place)
    .map((r) => entries[r.index])
    .filter((e) => e !== undefined);
