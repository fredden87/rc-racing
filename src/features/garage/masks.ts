/** Painting masks: whoever owns a livery has its mask, and can use it on every car. */
import type { CarSpec, Livery, LiveryPattern } from '@/features/cars';
import { CARS } from '@/features/cars';
import type { Progression } from '@/features/progression';

export const MASKS: readonly { readonly id: LiveryPattern; readonly name: string }[] = [
  { id: 'plain', name: 'Plain' },
  { id: 'sweep', name: 'Sweep' },
  { id: 'split', name: 'Split' },
  { id: 'bolt', name: 'Bolt' },
  { id: 'stripes', name: 'Stripes' },
  { id: 'checker', name: 'Checker' },
  { id: 'scallop', name: 'Flames' },
  { id: 'blocks', name: 'Blocks' },
];

type Owned = Pick<Progression, 'ownsCar' | 'ownsLivery'>;

/** A body in one colour needs no mask. */
export const ownsMask = (own: Owned, mask: LiveryPattern): boolean =>
  mask === 'plain' || CARS.some((c) => own.ownsCar(c.id) && c.liveries.some((l) => l.pattern === mask && own.ownsLivery(c.id, l.id)));

/** The livery that brings a mask for the least money, one for this car before all others. */
export const maskSource = (mask: LiveryPattern, carId: string): { readonly car: CarSpec; readonly livery: Livery } | null => {
  const found = CARS.flatMap((car) => car.liveries.filter((l) => l.pattern === mask).map((livery) => ({ car, livery })));
  const cost = (f: (typeof found)[number]): number => (f.car.id === carId ? 0 : 1e6 + f.car.price) + f.livery.price;
  return found.sort((a, b) => cost(a) - cost(b))[0] ?? null;
};
