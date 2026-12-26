import { brackish } from './data/brackish';
import { burro } from './data/burro';
import { haulaway } from './data/haulaway';
import { needle } from './data/needle';
import { quadrel } from './data/quadrel';
import { sidestep } from './data/sidestep';
import { skitter } from './data/skitter';
import { switchback } from './data/switchback';
import { thunderbox } from './data/thunderbox';
import { whippet } from './data/whippet';
import type { CarSpec } from './types';

export const CARS: readonly CarSpec[] = [skitter, quadrel, haulaway, brackish, needle, thunderbox, whippet, switchback];

/** The club's crawler, lent to whoever comes to the boulders. Nobody races it, so it is not for sale. */
export const CRAWLER: CarSpec = burro;

/** The club's drift car, lent for drift nights. */
export const DRIFTER: CarSpec = sidestep;

export const carById = (id: string): CarSpec => {
  const c = [...CARS, burro, sidestep].find((x) => x.id === id);
  if (!c) throw new Error(`unknown car ${id}`);
  return c;
};
