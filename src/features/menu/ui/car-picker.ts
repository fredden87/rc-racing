import { el } from '@/shared';
import type { CarSpec } from '@/features/cars';
import { CARS } from '@/features/cars';
import { GarageService } from '@/features/garage';
import { ProgressionService } from '@/features/progression';
import type { Env } from './env';
import type { Kit } from './kit';

/** At most three beside each other, and never one by itself in the last row. */
export const rowsOf = <T>(items: readonly T[]): T[][] => {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += rows.at(-1)?.length ?? 1) rows.push(items.slice(i, i + (items.length - i === 4 ? 2 : 3)));
  return rows;
};

export const carButtons = (kit: Kit, key: string, cars: readonly CarSpec[], current: string, onPick: (carId: string) => void): HTMLElement =>
  el('div', { class: 'stack' }, ...rowsOf(cars).map((row, i) => kit.segmented(`${key}-${i}`, row.map((c) => ({ value: c.id, label: c.name })), current, onPick)));

/** The player's cars, all or those that may enter an event. */
export const owned = ({ ctx }: Pick<Env, 'ctx'>, may: (carId: string) => boolean = () => true): CarSpec[] => {
  const wallet = ctx.services.get(ProgressionService);
  return CARS.filter((c) => wallet.ownsCar(c.id) && may(c.id));
};

/** Changes to another car of the player's own on the spot. Null where there is nothing to choose. */
export const ownCars = (env: Env, changed: () => void, may?: (carId: string) => boolean): HTMLElement | null => {
  const { ctx, kit, flow } = env;
  const own = owned(env, may);
  if (own.length < 2) return null;
  return carButtons(kit, 'own-car', own, flow.ride().carId, (id) => {
    ctx.services.get(GarageService).select(id);
    changed();
  });
};
