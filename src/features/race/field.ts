import { createRng } from '@/shared';
import type { CarSpec } from '@/features/cars';
import { CARS, carById, defaultSetup } from '@/features/cars';
import type { TrackDef } from '@/features/tracks';
import type { EntryConfig, ResultRow } from './types';

/** The regulars of every club race. */
export const DRIVERS = [
  { name: 'Juno Park', number: 14, skill: 0.92 },
  { name: 'Teo Marsh', number: 3, skill: 0.75 },
  { name: 'Ines Calder', number: 88, skill: 0.62 },
  { name: 'Bo Lindqvist', number: 41, skill: 0.45 },
  { name: 'Priya Dass', number: 27, skill: 0.3 },
] as const;

const suits = (spec: CarSpec, track: TrackDef): boolean =>
  spec.style === 'touring' ? track.surface === 'asphalt' || track.surface === 'carpet' : true;

/**
 * Opponents, half of them nitro. A class race gives everyone the player's kind of car, as at a real
 * meeting; an open class mixes whatever suits the track. The player starts last.
 */
export const createField = (
  track: TrackDef,
  player: EntryConfig | null,
  opponents: number,
  seed: number,
  openClass = false,
): EntryConfig[] => {
  const rng = createRng(seed);
  const pool = CARS.filter((c) => suits(c, track));
  const mine = player ? carById(player.carId) : null;
  const field = DRIVERS.slice(0, opponents).map((d, i): EntryConfig => {
    const spec = mine && !openClass ? mine : rng.pick(pool);
    return {
      name: d.name,
      driver: 'ai',
      carId: spec.id,
      power: (i + seed) % 2 === 0 ? 'electric' : 'nitro',
      setup: { ...defaultSetup(spec), tire: bestTire(spec, track) },
      look: { livery: rng.pick(spec.liveries).id, custom: null, number: d.number },
      skill: d.skill,
    };
  });
  return player ? [...field, player] : field;
};

/** The compound an experienced driver would mount here. */
export const bestTire = (spec: CarSpec, track: TrackDef): CarSpec['defaultTire'] => {
  if (track.surface === 'asphalt') return 'slick';
  if (track.surface === 'clay' || track.surface === 'carpet') return spec.style === 'touring' ? 'slick' : 'pin';
  return 'block';
};

/** The grid a qualifying result earns: fastest first. */
export const gridFromResults = (entries: readonly EntryConfig[], results: readonly ResultRow[]): EntryConfig[] =>
  [...results]
    .sort((a, b) => a.place - b.place)
    .map((r) => entries[r.index])
    .filter((e) => e !== undefined);
