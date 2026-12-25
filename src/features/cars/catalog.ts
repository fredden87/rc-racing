import { brackish } from './data/brackish';
import { burro } from './data/burro';
import { haulaway } from './data/haulaway';
import { needle } from './data/needle';
import { quadrel } from './data/quadrel';
import { skitter } from './data/skitter';
import { thunderbox } from './data/thunderbox';
import { whippet } from './data/whippet';
import type { CarSpec } from './types';

export const CARS: readonly CarSpec[] = [skitter, quadrel, haulaway, brackish, needle, thunderbox, whippet];

/** The club's crawler, lent to whoever comes to the boulders. Nobody races it, so it is not for sale. */
export const CRAWLER: CarSpec = burro;

export const carById = (id: string): CarSpec => {
  const c = [...CARS, burro].find((x) => x.id === id);
  if (!c) throw new Error(`unknown car ${id}`);
  return c;
};
