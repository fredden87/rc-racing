import { carById, defaultSetup } from '@/features/cars';
import type { SessionConfig } from '@/features/race';
import { bestTire, createField } from '@/features/race';
import type { Weather } from '@/features/surfaces';
import type { TimeOfDay, TrackDef } from '@/features/tracks';

export const HEAT_SECONDS = 150;

/** The heat before one's own: six people who hold a transmitter for the first or second time. */
export const beginnersHeat = (track: TrackDef, time: TimeOfDay, weather: Weather, seed: number): SessionConfig => {
  const field = { roster: 'newcomers', openClass: true, lots: true, weather } as const;
  const spec = carById('skitter');
  // The sixth car is the club's own, lent to somebody who came to watch.
  const lent = {
    name: 'Club car',
    driver: 'ai',
    carId: spec.id,
    power: 'electric',
    setup: { ...defaultSetup(spec), tire: bestTire(track, weather) },
    look: { livery: spec.liveries[seed % spec.liveries.length]?.id ?? '', custom: null, number: 5 },
    skill: 0.4,
  } as const;
  return {
    mode: 'quick',
    title: "Beginners' heat",
    trackId: track.id,
    time,
    weather,
    limit: { kind: 'time', seconds: HEAT_SECONDS },
    start: 'grid',
    difficulty: 'easy',
    duty: true,
    seed,
    assists: { steering: 0.6, stability: 0.6 },
    entries: createField(track, lent, 5, seed, field),
  };
};
