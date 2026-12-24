import type { Slice } from '@/shared';
import { defineService } from '@/shared';
import type { CarLook, CarSetup } from '@/features/cars';
import { carById, defaultSetup } from '@/features/cars';
import type { PowerType } from '@/features/powertrain';

/** A car the way the player has it: this is what goes on the grid. */
export interface Loadout {
  readonly carId: string;
  readonly power: PowerType;
  readonly setup: CarSetup;
  readonly look: CarLook;
}
export interface Garage {
  /** The car the player races. Always one they own. */
  readonly selected: Loadout;
  forCar(carId: string): Loadout;
  onChange(handler: () => void): () => void;
}
export const GarageService = defineService<Garage>('garage');

export const garageSlice: Slice = {
  id: 'garage',
  register: (ctx) => {
    const forCar = (carId: string): Loadout => {
      const spec = carById(carId);
      return { carId, power: 'electric', setup: defaultSetup(spec), look: { livery: spec.liveries[0]?.id ?? '', custom: null, number: 7 } };
    };
    ctx.services.provide(GarageService, { selected: forCar('skitter'), forCar, onChange: () => () => undefined });
    ctx.screens.add({ id: 'garage', mount: () => () => undefined });
  },
};
