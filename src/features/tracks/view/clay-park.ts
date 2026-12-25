import type { Canopy } from './foliage';
import { outside, still } from './outskirts';
import type { Terrain, VenueLife } from './outskirts';
import type { Kit } from './props';
import { crowd, dressing, hedge, loose, occupied, paddock, postAndRail, spots, treeLine } from './surroundings';

/** The clay park: post and rail, a paddock and the water bowser. */
export const clayPark = (kit: Kit, canopy: Canopy, terrain: Terrain): VenueLife => {
  const { site, sets, shapes } = kit;
  const rect = site.track.venue;
  const taken = occupied(kit);
  paddock(kit);
  loose(kit);
  // A show draws more people than a race.
  crowd(kit, rect, site.track.def.judges ? 34 : 12, taken);
  dressing(kit, rect, true);
  postAndRail(kit, rect, '#8b6b46');
  // The water bowser that keeps the clay damp between rounds, parked well off the track.
  for (const [x, z] of spots(kit, rect, 1, 1.4, taken, 1.25)) {
    const y = site.height(x, z);
    sets.gloss.frame(x, y, z, 0.6);
    sets.gloss.part(shapes.wheel, '#2f6f9e', 0, 0.75, 0, 0.45, 1.3, 0.45, 0, 0, Math.PI / 2);
    sets.metal.frame(x, y, z, 0.6);
    for (const side of [-0.55, 0.55]) sets.metal.link(shapes.rod, '#55595f', side, 0, 0, side, 0.45, 0, 0.03);
    sets.matte.frame(x, y, z, 0.6);
    for (let i = 0; i < 5; i++) sets.matte.part(shapes.wheel, i % 2 ? '#2e6a3c' : '#255831', 0.95, 0.03 + i * 0.022, 0.1, 0.32 - i * 0.02, 0.025, 0.32 - i * 0.02);
  }
  treeLine(kit, canopy, rect, 40, '#8aa35a', (x, z) => outside(site, terrain, x, z), () => true);
  hedge(kit, canopy, rect.x0 - 1.4, rect.z1 + 1.4, rect.x1 + 1.4, rect.z1 + 1.4, 1.25);
  return still;
};
