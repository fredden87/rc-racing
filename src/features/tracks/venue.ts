import type { Rect, TrackDef, VenueStyle } from './types';

/** Metres between the centre line at its widest and the fence or wall around the ground. */
const APRON: Readonly<Record<VenueStyle, number>> = { claypark: 6, hall: 4.6, backyard: 5.5, beach: 5.5, floodlit: 6.5, harbour: 5.5 };

/** The ground within `margin` metres of a track that spans `core`, with room for the drivers' stand. */
export const groundsAround = (core: Rect, stand: TrackDef['stand'], margin: number): Rect => ({
  x0: Math.min(core.x0 - margin, stand.x - margin - 3),
  // The stand's stairs reach three and a half metres back.
  z0: Math.min(core.z0 - margin, stand.z - Math.max(4.4, margin * 0.7)),
  x1: Math.max(core.x1 + margin, stand.x + margin + 3),
  z1: Math.max(core.z1 + margin, stand.z + margin * 0.7),
});

/** The ground the club has fenced off. */
export const venueOf = (def: TrackDef, core: Rect): Rect => {
  const rect = groundsAround(core, def.stand, APRON[def.venue]);
  // The house stands behind the drivers.
  return def.venue === 'backyard' ? { ...rect, z0: Math.min(rect.z0, def.stand.z - 5) } : rect;
};
