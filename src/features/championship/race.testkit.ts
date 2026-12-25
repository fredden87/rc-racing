import { createEventBus, FIXED_DT } from '@/shared';
import type { Difficulty } from '@/features/ai-drivers';
import { carById, defaultSetup } from '@/features/cars';
import type { PowerType } from '@/features/powertrain';
import type { EntryConfig, RaceLimit, Session, SessionConfig } from '@/features/race';
import { bestTire, createSession } from '@/features/race';
import type { Weather } from '@/features/surfaces';
import type { Track } from '@/features/tracks';
import { buildTrack, TRACKS } from '@/features/tracks';

// Shared by the tests that run whole races with AI drivers. Those are split over files because files run side by side.

export const REPORT = process.env['DRIVE_REPORT'] === '1';
/** Every `of`th track from `part` on, for tests over all tracks that take too long for one file. */
export const share = (part: number, of: number): string[] => TRACKS.map((t) => t.id).filter((_, i) => i % of === part);
const built = new Map<string, Track>();
export const trackFor = (id: string): Track => {
  let t = built.get(id);
  if (!t) {
    const def = TRACKS.find((x) => x.id === id);
    if (!def) throw new Error(`unknown track ${id}`);
    t = buildTrack(def);
    built.set(id, t);
  }
  return t;
};

export const entry = (track: Track, carId: string, power: PowerType, i = 0): EntryConfig => {
  const spec = carById(carId);
  return {
    name: `Driver ${i}`,
    driver: 'ai',
    carId,
    power,
    setup: { ...defaultSetup(spec), tire: bestTire(track.def) },
    look: { livery: spec.liveries[0]?.id ?? '', custom: null, number: i },
    skill: 0.3 + i * 0.12,
  };
};

export const race = (track: Track, entries: EntryConfig[], limit: RaceLimit, difficulty: Difficulty = 'medium', seed = 21, weather: Weather = 'dry'): Session => {
  const config: SessionConfig = {
    mode: 'quick',
    trackId: track.def.id,
    time: 'noon',
    weather,
    limit,
    start: 'grid',
    difficulty,
    seed,
    assists: { steering: 0.5, stability: 0.5 },
    entries,
  };
  return createSession(config, createEventBus(), null, track);
};

export const run = (s: Session, seconds: number): void => {
  const steps = Math.round(seconds / FIXED_DT);
  for (let i = 0; i < steps && s.phase !== 'finished'; i++) s.step(FIXED_DT);
};
