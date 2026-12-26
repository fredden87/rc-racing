import type { Part } from './types';

export const PARTS: readonly Part[] = [
  { id: 'tires-pin', name: 'Mini pin tyre set', note: 'For packed clay and carpet. Fits any car.', price: 250 },
  { id: 'tires-block', name: 'Step block tyre set', note: 'For dirt, grass, sand and gravel. Fits any car.', price: 250 },
  { id: 'tires-slick', name: 'Slick tyre set', note: 'For asphalt and tight carpet. Fits any car.', price: 300 },
  { id: 'gear-set', name: 'Pinion and spur set', note: 'Unlocks the gearing slider: punch or top speed.', price: 400 },
  { id: 'shock-kit', name: 'Shock and spring kit', note: 'Unlocks stiffness and ride height.', price: 500 },
  { id: 'light-kit', name: 'LED light kit', note: 'White in front, red behind, brighter when you brake. Lights the track ahead from dusk on. Fits any car.', price: 350 },
];
