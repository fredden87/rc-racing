/** The club's handicapper: works out how long each car waits after the tone, so that all of them should reach the flag together. */
import { createEventBus, FIXED_DT } from '@/shared';
import type { Track } from '@/features/tracks';
import { buildTrack, trackById } from '@/features/tracks';
import { createSession, standingIn } from './session';
import type { RaceLimit, SessionConfig } from './types';

/** Laps from rest until a rival has shown what they can do, and when to stop waiting for them. */
const LAPS = 3;
const GIVE_UP = 130;
/** Nobody waits longer than this share of the slowest lap, or the first car would come round to a grid with cars on it. */
const LONGEST = 0.75;

/** What the rivals of a race lap, each timed alone on an empty track, in the order of its entries. Null for people. */
export const fieldPace = (config: SessionConfig, track: Track = buildTrack(trackById(config.trackId))): (number | null)[] => {
  const laps = config.entries.map((entry, index) => {
    if (entry.driver !== 'ai') return null;
    const entries = [{ ...entry, standing: standingIn(config.entries, index) }];
    const s = createSession({ ...config, limit: { kind: 'open' }, start: 'grid', entries, seed: config.seed + index }, createEventBus(), null, track);
    const car = s.competitors[0];
    for (let i = 0; car && i < GIVE_UP / FIXED_DT && car.lap < LAPS; i++) s.step(FIXED_DT);
    return Math.min(...(car?.lapTimes ?? []));
  });
  // Whoever never got round counts with the slowest.
  const slowest = Math.max(1, ...laps.map((l) => (l !== null && Number.isFinite(l) ? l : 0)));
  return laps.map((l) => (l === null || Number.isFinite(l) ? l : slowest));
};

/** Seconds each car waits, for cars that lap in `laps` seconds. The slowest leaves on the tone. */
export const headStartsFor = (laps: readonly number[], limit: RaceLimit): number[] => {
  const slowest = Math.max(...laps);
  const distance = limit.kind === 'laps' ? limit.laps : limit.kind === 'time' ? Math.ceil(limit.seconds / slowest) : 0;
  const waits = laps.map((lap) => distance * (slowest - lap));
  const share = Math.min(1, (LONGEST * slowest) / Math.max(1e-6, ...waits));
  return waits.map((w) => Math.round(w * share * 10) / 10);
};

/** The race as a handicap: slowest at the front of the grid, each car called off in its turn. `mine` is what the people in it lap, if anybody knows. */
export const withHandicap = (config: SessionConfig, mine: number | null, track?: Track): SessionConfig => {
  const pace = fieldPace(config, track);
  const slowest = Math.max(...pace.map((p) => p ?? 0));
  const field = config.entries.map((entry, i) => ({ entry, lap: pace[i] ?? mine ?? slowest })).sort((a, b) => b.lap - a.lap);
  return { ...config, entries: field.map((f) => f.entry), headStarts: headStartsFor(field.map((f) => f.lap), config.limit) };
};
