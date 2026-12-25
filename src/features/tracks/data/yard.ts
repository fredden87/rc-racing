import type { TrackDef } from '../types';

/**
 * Where the club jumps for show: one loop with two ramps no race track may have. It is no part of the catalog,
 * as nobody races here.
 */
export const yard: TrackDef = {
  id: 'yard',
  name: 'Foxhole Jump Yard',
  place: 'Behind the clay park',
  blurb: 'Two ramps of packed clay, the taller one as high as six cars on top of each other. Come in quick, turn over and land on your wheels.',
  venue: 'claypark',
  surface: 'clay',
  outside: 'dirt',
  width: 4.4,
  edge: 'pipe',
  nodes: [
    { x: -18, z: 0 },
    { x: -12, z: 0 },
    { x: -6, z: 0 },
    { x: 0, z: 0 },
    { x: 6, z: 0 },
    { x: 12, z: 0 },
    { x: 18, z: 0 },
    { x: 22.4, z: 2.2 },
    { x: 24.2, z: 6.8 },
    { x: 22.4, z: 11.4 },
    { x: 18, z: 13.6 },
    { x: 12, z: 13.6 },
    { x: 6, z: 13.6 },
    { x: 0, z: 13.6 },
    { x: -6, z: 13.6 },
    { x: -12, z: 13.6 },
    { x: -18, z: 13.6 },
    { x: -22.4, z: 11.4 },
    { x: -24.2, z: 6.8 },
    { x: -22.4, z: 2.2 },
  ],
  features: [
    { kind: 'tabletop', at: 1.5, up: 1.9, flat: 4.6, down: 4.4, height: 0.74 },
    { kind: 'berm', at: 6, to: 10, height: 0.34 },
    { kind: 'double', at: 11.5, up: 2.2, gap: 6, down: 4.6, height: 0.92 },
    { kind: 'berm', at: 16, to: 20, height: 0.34 },
  ],
  terrain: { height: 0.16, scale: 9 },
  pit: { at: 18.2, to: 1.3, side: 1 },
  start: 0.5,
  stand: { x: 1, z: -9, height: 2.3 },
  // Straight ahead of whoever has just landed, outside the bends.
  judges: [
    { x: 27.6, z: 0.9, yaw: -1.52 },
    { x: -27.6, z: 12.7, yaw: 1.62 },
  ],
  times: ['dusk', 'noon', 'morning'],
  laps: { short: 3, normal: 5, long: 9 },
  draw: 1,
  seed: 71,
};
