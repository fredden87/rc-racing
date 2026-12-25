import { clamp01, createRng } from '@/shared';
import type { Difficulty } from '@/features/ai-drivers';
import type { CarSpec } from '@/features/cars';
import { CARS, carById, defaultSetup, setupGrip } from '@/features/cars';
import type { Tire, TireId, Weather } from '@/features/surfaces';
import { surfaceIndex, tireGrip, TIRES } from '@/features/surfaces';
import type { TrackDef } from '@/features/tracks';
import { tunedFor } from './forecast';
import type { EntryConfig, RaceLimit, ResultRow } from './types';

/** The regulars of every club race: how good they are anywhere, the track they grew up on and the colours they paint every car in. */
export const DRIVERS = [
  { name: 'Juno Park', number: 14, skill: 0.62, home: 'foxhole', paint: { base: '#f0bf1a', accent: '#1d2a44', trim: '#f7f3ea' } },
  { name: 'Teo Marsh', number: 3, skill: 0.6, home: 'boxwood', paint: { base: '#2277d8', accent: '#f7f3ea', trim: '#10203a' } },
  { name: 'Ines Calder', number: 88, skill: 0.58, home: 'saltpan', paint: { base: '#efebe2', accent: '#c4283a', trim: '#22262c' } },
  { name: 'Bo Lindqvist', number: 41, skill: 0.56, home: 'backyard', paint: { base: '#37a04e', accent: '#f3e2b0', trim: '#14301c' } },
  { name: 'Priya Dass', number: 27, skill: 0.54, home: 'lanternfield', paint: { base: '#c23a8f', accent: '#bfe9ea', trim: '#2a1430' } },
] as const;

/** What knowing every bump of a track is worth, and how far a good or a bad day goes. */
const HOME = 0.14;
const FORM = 0.22;

/** The regular who knows this track best. */
export const localAt = (trackId: string): string | null => DRIVERS.find((d) => d.home === trackId)?.name ?? null;

/** One form per driver, event and track: the same in the heat and the main, another at the next round. */
const formOf = (track: TrackDef, seed: number): number[] => {
  let mixed = seed;
  for (let i = 0; i < track.id.length; i++) mixed = (Math.imul(mixed, 31) + track.id.charCodeAt(i)) >>> 0;
  const rng = createRng(mixed);
  return DRIVERS.map((d) => clamp01(d.skill + (d.home === track.id ? HOME : 0) + rng.range(-FORM, FORM)));
};

/** Whether a car can race here at all: a touring car only runs on smooth ground. */
export const suits = (spec: CarSpec, track: TrackDef): boolean =>
  spec.style === 'touring' ? track.surface === 'asphalt' || track.surface === 'carpet' : true;

/** Who races and who stands where when no heat decides it: drawn from a hat, as a club does. */
const drawLots = (seed: number): number[] => {
  const rng = createRng(seed ^ 0x5bd1e995);
  const lots = DRIVERS.map(() => rng.next());
  return DRIVERS.map((_, i) => i).sort((a, b) => (lots[a] ?? 0) - (lots[b] ?? 0));
};

interface FieldOptions {
  /** Cars of every class instead of the player's own. */
  readonly openClass?: boolean;
  /** Draw the rivals and their order; otherwise they come in the order of DRIVERS. */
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
  { openClass = false, lots = false, weather = 'dry', tuned }: FieldOptions = {},
): EntryConfig[] => {
  const rng = createRng(seed);
  const pool = CARS.filter((c) => suits(c, track));
  const mine = player ? carById(player.carId) : null;
  const form = formOf(track, seed);
  const order = lots ? drawLots(seed) : DRIVERS.map((_, i) => i);
  const field = order.slice(0, opponents).map((who, i): EntryConfig => {
    const d = DRIVERS[who] as (typeof DRIVERS)[number];
    const spec = mine && !openClass ? mine : rng.pick(pool);
    const power = (i + seed) % 2 === 0 ? 'electric' : 'nitro';
    const setup = { ...defaultSetup(spec), tire: bestTire(track, weather) };
    return {
      name: d.name,
      driver: 'ai',
      carId: spec.id,
      power,
      setup: tuned ? tunedFor({ carId: spec.id, power, setup }, track, tuned.limit, tuned.difficulty, weather) : setup,
      look: { livery: rng.pick(spec.liveries).id, custom: d.paint, number: d.number },
      skill: form[who] ?? d.skill,
    };
  });
  return player ? [...field, player] : field;
};

/** The compound an experienced driver would mount here: the most grip over the whole lap, whatever the car. */
export const bestTire = (track: TrackDef, weather: Weather = 'dry'): TireId => {
  const gripOf = (tire: Tire): number => track.nodes.reduce((sum, n) => sum + tireGrip(tire, n.surface ?? track.surface, weather), 0);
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
