import type { Slice } from '@/shared';
import { defineService } from '@/shared';
import { ProgressionService } from '@/features/progression';
import type { Garage } from './store';
import { createGarageStore } from './store';
import { registerGarageScreen } from './ui/screen';

export type { Garage, GarageStore, Loadout } from './store';
export { createGarageStore, DEFAULT_NUMBER } from './store';
export type { CarStats } from './stats';
export { carStats } from './stats';

export const GarageService = defineService<Garage>('garage');

export const garageSlice: Slice = {
  id: 'garage',
  register: (ctx) => {
    const progression = ctx.services.get(ProgressionService);
    const store = createGarageStore(
      () => progression,
      () => ctx.requestSave(),
    );
    ctx.services.provide(GarageService, store);
    ctx.saves.add({ id: 'garage', version: 1, dump: store.dump, load: store.load, reset: store.reset });
    registerGarageScreen(ctx, store);
  },
};
