import type { TrackDef } from '../types';

/**
 * Where the club goes for a drag night: two lanes and a way back. It is no part of the catalog, as nobody races laps here.
 * The strip is a tenth of a quarter mile, 132 feet, with room to stop behind it.
 */
export const strip: TrackDef = {
  id: 'strip',
  name: 'Cordage Quay Strip',
  place: 'Along the water, behind the stacks',
  blurb: 'Two lanes side by side, 132 feet from the tree to the line: a quarter mile at a tenth of the size. Straight, short and over in three seconds.',
  venue: 'harbour',
  surface: 'asphalt',
  outside: 'asphalt',
  width: 2.5,
  edge: 'curb',
  nodes: [
    ...Array.from({ length: 14 }, (_, i) => ({ x: -40 + i * 6, z: 0 })),
    { x: 42.4, z: 2, width: 2.6 },
    { x: 44, z: 5, width: 2.6 },
    { x: 42.4, z: 8, width: 2.6 },
    ...Array.from({ length: 14 }, (_, i) => ({ x: 38 - i * 6, z: 9.6, width: 2.6 })),
    { x: -44.4, z: 8, width: 2.6 },
    { x: -46, z: 5, width: 2.6 },
    { x: -44.4, z: 2, width: 2.6 },
  ],
  features: [],
  terrain: { height: 0, scale: 12 },
  pit: { at: 20, to: 26, side: 1 },
  start: 1.5,
  strip: 40.23,
  stand: { x: -8, z: -8.4, height: 2.3 },
  times: ['dusk', 'noon', 'morning'],
  laps: { short: 1, normal: 1, long: 1 },
  draw: 1,
  seed: 1320,
};
