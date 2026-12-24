import { GarageService } from '@/features/garage';
import { PARTS, ProgressionService } from '@/features/progression';
import type { TireId } from '@/features/surfaces';
import { TIRES } from '@/features/surfaces';
import type { Env } from './env';

export const tireName = (id: TireId): string => TIRES.find((t) => t.id === id)?.name ?? id;

/**
 * One press to the quickest set: fits it when it lies in the drawer, buys and fits it when it does not.
 * Nothing when it is on the car already or costs more than there is; the garage tells the rest.
 */
export const swapTires = ({ ctx, kit, flow }: Env, wanted: TireId, changed: () => void): HTMLElement | null => {
  const ride = flow.ride();
  if (ride.setup.tire === wanted) return null;
  const garage = ctx.services.get(GarageService);
  const wallet = ctx.services.get(ProgressionService);
  const setup = { ...ride.setup, tire: wanted };
  const fit = (): void => {
    garage.setSetup(ride.carId, setup);
    changed();
  };
  if (wallet.allows(ride.carId, setup)) return kit.button(`Fit ${tireName(wanted)}`, fit, { class: 'btn-quiet btn-swap', key: 'swap' });
  const set = PARTS.find((p) => p.id === `tires-${wanted}`);
  if (!set || set.price > wallet.credits) return null;
  const buy = (): void => {
    if (wallet.buyPart(set.id)) fit();
  };
  return kit.button(`Buy and fit ${tireName(wanted)}, ${set.price} credits`, buy, { class: 'btn-quiet btn-swap', key: 'swap' });
};
