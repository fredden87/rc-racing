import type { CarLook, CarSpec, Livery } from './types';

export const liveryOf = (spec: CarSpec, look: CarLook): Livery => {
  const livery = spec.liveries.find((l) => l.id === look.livery) ?? spec.liveries[0];
  if (!livery) throw new Error(`${spec.id} has no livery`);
  return livery;
};

/** The colours a car is painted in: its own, or those of its livery. */
export const paintOf = (spec: CarSpec, look: CarLook): NonNullable<CarLook['custom']> => look.custom ?? liveryOf(spec, look);
