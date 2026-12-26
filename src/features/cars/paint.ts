import type { CarLook, CarSpec, Livery, RimDye } from './types';

export const liveryOf = (spec: CarSpec, look: CarLook): Livery => {
  const livery = spec.liveries.find((l) => l.id === look.livery) ?? spec.liveries[0];
  if (!livery) throw new Error(`${spec.id} has no livery`);
  return livery;
};

/** The colours a car is painted in: its own, or those of its livery. */
export const paintOf = (spec: CarSpec, look: CarLook): NonNullable<CarLook['custom']> => look.custom ?? liveryOf(spec, look);

/** What the wheels can be dyed in. */
export const RIMS: readonly { readonly id: RimDye; readonly name: string; readonly color: string }[] = [
  { id: 'white', name: 'White', color: '#eceae2' },
  { id: 'yellow', name: 'Yellow', color: '#f0c419' },
  { id: 'black', name: 'Black', color: '#1f2125' },
  { id: 'grey', name: 'Grey', color: '#9aa0a6' },
  { id: 'orange', name: 'Orange', color: '#ea5a16' },
  { id: 'blue', name: 'Blue', color: '#1c62c4' },
  { id: 'green', name: 'Green', color: '#58b52c' },
];
