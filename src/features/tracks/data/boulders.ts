import type { TrackDef } from '../types';

const course = (id: string, name: string, blurb: string, seed: number, crawl: NonNullable<TrackDef['crawl']>): TrackDef => ({
  id,
  name,
  place: 'Beyond the salt pan',
  blurb,
  venue: 'beach',
  surface: 'gravel',
  outside: 'sand',
  width: 3,
  edge: 'hose',
  nodes: [
    { x: -9, z: 0 },
    { x: -4.5, z: -0.6 },
    { x: 0, z: 0.4 },
    { x: 4.5, z: -0.4 },
    { x: 8.6, z: 0.8 },
    { x: 10.6, z: 4 },
    { x: 8.4, z: 7.2 },
    { x: 4, z: 7.4 },
    { x: 0, z: 6 },
    { x: -4, z: 7.4 },
    { x: -8.6, z: 7.6 },
    { x: -11.4, z: 5 },
    { x: -11.6, z: 2 },
  ],
  features: [],
  terrain: { height: 0.12, scale: 7 },
  pit: { at: 12, to: 0.4, side: 1 },
  start: 0.5,
  crawl,
  stand: { x: 0, z: -6, height: 2.3 },
  times: ['dusk', 'noon', 'morning'],
  laps: { short: 1, normal: 1, long: 1 },
  draw: 1,
  seed,
});

/**
 * Where the club goes crawling: three courses among the boulders, none of them for racing. The seeds are chosen: the tests hold that whoever
 * reads the rocks can get round without a point, and what it costs to drive straight at the next gate.
 */
export const boulders: readonly TrackDef[] = [
  course('goatpath', 'Goat Path', 'Knee-high to a buggy and well apart. A first look at what locked axles and soft tyres can climb.', 4404, { gates: 8, height: 0.17, cover: 0.55 }),
  course('stairwell', 'Stairwell', 'Slabs on slabs, with a gate wherever the easy way round was. Look first, then drive.', 4222, { gates: 10, height: 0.26, cover: 0.75 }),
  course('molars', 'The Molars', 'Boulders as tall as the car, hardly a wheel’s width between them. Nobody hurries here.', 4235, { gates: 10, height: 0.35, cover: 0.9 }),
];
