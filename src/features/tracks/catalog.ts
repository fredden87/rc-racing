import { backyard } from './data/backyard';
import { boxwood } from './data/boxwood';
import { foxhole } from './data/foxhole';
import { lanternfield } from './data/lanternfield';
import { quayside } from './data/quayside';
import { saltpan } from './data/saltpan';
import { touchline } from './data/touchline';
import type { Weather } from '@/features/surfaces';
import type { TrackDef } from './types';

export const TRACKS: readonly TrackDef[] = [foxhole, boxwood, backyard, saltpan, lanternfield, quayside, touchline];

export const trackById = (id: string): TrackDef => {
  const t = TRACKS.find((x) => x.id === id);
  if (!t) throw new Error(`unknown track ${id}`);
  return t;
};

/** The weather a track can have: no rain gets into the hall. */
export const weathersOf = (track: TrackDef): readonly Weather[] => (track.venue === 'hall' ? ['dry'] : ['dry', 'wet']);
