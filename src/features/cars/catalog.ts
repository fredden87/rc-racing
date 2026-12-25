import { brackish } from './data/brackish';
import { haulaway } from './data/haulaway';
import { needle } from './data/needle';
import { quadrel } from './data/quadrel';
import { skitter } from './data/skitter';
import { thunderbox } from './data/thunderbox';
import { whippet } from './data/whippet';
import type { CarSpec } from './types';

export const CARS: readonly CarSpec[] = [skitter, quadrel, haulaway, brackish, needle, thunderbox, whippet];

/** Low cars on slicks: they need smooth ground. */
export const isRoadCar = ({ style }: Pick<CarSpec, 'style'>): boolean => style === 'touring' || style === 'formula';

export const carById = (id: string): CarSpec => {
  const c = CARS.find((x) => x.id === id);
  if (!c) throw new Error(`unknown car ${id}`);
  return c;
};
