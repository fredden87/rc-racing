export type BrandId = 'kilowatt' | 'parrot' | 'mudlark' | 'hobbies' | 'orchard' | 'slidewell' | 'owl';

/** A firm with banners round the tracks and stickers on the cars. */
export interface Brand {
  readonly id: BrandId;
  readonly name: string;
  /** What fits on a sticker. */
  readonly short: string;
  readonly back: string;
  readonly ink: string;
  readonly bar: string;
  /** The body of a car of theirs: brighter than a banner, to be told apart across a track and on the map. */
  readonly paint: string;
}

/** Every brand here is made up for the game. */
export const BRANDS: readonly Brand[] = [
  { id: 'kilowatt', name: 'Kilowatt Kin', short: 'KILOWATT', back: '#0e5f6b', ink: '#f4efdf', bar: '#f4c542', paint: '#1493a6' },
  { id: 'parrot', name: 'Piston Parrot', short: 'PARROT', back: '#d9481c', ink: '#fdf6e6', bar: '#173b2c', paint: '#e0491a' },
  { id: 'mudlark', name: 'Mudlark Tyres', short: 'MUDLARK', back: '#e9dcc0', ink: '#3a2a1c', bar: '#b3391d', paint: '#ecdcb4' },
  { id: 'hobbies', name: 'Grip & Son Hobbies', short: 'GRIP & SON', back: '#1f3a68', ink: '#eef2f7', bar: '#f26a1b', paint: '#2c6fd0' },
  { id: 'orchard', name: 'Voltage Orchard', short: 'ORCHARD', back: '#2f5b34', ink: '#f6f2da', bar: '#d6e25a', paint: '#47a04f' },
  { id: 'slidewell', name: 'Slidewell Dampers', short: 'SLIDEWELL', back: '#f2f0ea', ink: '#1a1d22', bar: '#c4202b', paint: '#f2f0ea' },
  { id: 'owl', name: 'Night Owl Cells', short: 'NIGHT OWL', back: '#241a3f', ink: '#f2ecff', bar: '#f2a51b', paint: '#8a63e0' },
];
