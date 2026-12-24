import type { CarSpec } from '@/features/cars';
import { CARS } from '@/features/cars';
import type { Progression } from './types';

export interface Goal {
  readonly car: CarSpec;
  /** Credits still to earn, 0 when the car can be bought now. */
  readonly missing: number;
}

/** The car to save for: the dearest one in reach, or else the cheapest not in the garage yet. Null with all of them. */
export const nextGoal = ({ credits, ownsCar }: Pick<Progression, 'credits' | 'ownsCar'>): Goal | null => {
  const wanted = CARS.filter((c) => !ownsCar(c.id)).sort((a, b) => a.price - b.price);
  const car = wanted.filter((c) => c.price <= credits).pop() ?? wanted[0];
  return car ? { car, missing: Math.max(0, car.price - credits) } : null;
};
