import { backyard } from './data/backyard';
import { boulders } from './data/boulders';
import { boxwood } from './data/boxwood';
import { ferrisbowl } from './data/ferrisbowl';
import { foxhole } from './data/foxhole';
import { kettledrum } from './data/kettledrum';
import { lanternfield } from './data/lanternfield';
import { larchhollow } from './data/larchhollow';
import { levelnine } from './data/levelnine';
import { quayside } from './data/quayside';
import { saltpan } from './data/saltpan';
import { strip } from './data/strip';
import { topdeck } from './data/topdeck';
import { touchline } from './data/touchline';
import { yard } from './data/yard';
import type { Weather } from '@/features/surfaces';
import { WEATHER_KINDS } from '@/features/surfaces';
import { baseOf, mirror } from './mirror';
import type { TrackDef } from './types';
import { indoors } from './venue';

export const TRACKS: readonly TrackDef[] = [foxhole, boxwood, backyard, saltpan, lanternfield, quayside, touchline, larchhollow, kettledrum, levelnine, ferrisbowl];
/** The same tracks the other way round, to be raced and timed like them. */
export const MIRRORED: readonly TrackDef[] = TRACKS.map(mirror);

/** A track of the club as built or mirrored. A layout of the player's own is what it is. */
export const layoutOf = (track: TrackDef, mirrored: boolean): TrackDef => (mirrored ? MIRRORED : TRACKS).find((t) => baseOf(t.id) === baseOf(track.id)) ?? track;

/** For freestyle, not for racing: it is in no list of tracks. */
export const JUMP_YARD: TrackDef = yard;
/** For drag nights, likewise. */
export const DRAG_STRIP: TrackDef = strip;
/** For drift nights. */
export const DRIFT_COURSE: TrackDef = topdeck;
/** For crawling, from the easiest to the hardest. */
export const BOULDERS: readonly TrackDef[] = boulders;

let own: readonly TrackDef[] = [];
/** The player's own layouts. They can be raced like the others, but have no part in the club's series, paid lap boards and club nights. */
export const ownTracks = (): readonly TrackDef[] => own;
export const setOwnTracks = (tracks: readonly TrackDef[]): void => {
  own = tracks;
};

/** A track of the catalog or of the player's own, null for one that is gone. */
export const findTrack = (id: string): TrackDef | null => TRACKS.find((t) => t.id === id) ?? MIRRORED.find((t) => t.id === id) ?? own.find((t) => t.id === id) ?? [yard, strip, topdeck, ...boulders].find((t) => t.id === id) ?? null;

export const trackById = (id: string): TrackDef => {
  const t = findTrack(id);
  if (!t) throw new Error(`unknown track ${id}`);
  return t;
};

/** The weather a track can have: no rain gets under a roof, and in the winter wood it freezes. */
export const weathersOf = (track: TrackDef): readonly Weather[] => (indoors(track.venue) ? ['dry'] : snows(track) ? ['dry', 'shower'] : WEATHER_KINDS);

/** Whether a shower comes down as snow here. */
export const snows = (track: TrackDef): boolean => track.venue === 'winter';
