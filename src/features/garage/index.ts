import type { Slice } from '@/shared';
import { defineService } from '@/shared';
import { ProgressionService } from '@/features/progression';
import { SponsorService } from '@/features/sponsors';
import type { Garage } from './store';
import { createGarageStore } from './store';
import { registerGarageScreen } from './ui/screen';

export const GarageService = defineService<Garage>('garage');

export const garageSlice: Slice = {
  id: 'garage',
  register: (ctx) => {
    const progression = ctx.services.get(ProgressionService);
    const sponsors = ctx.services.get(SponsorService);
    const store = createGarageStore(
      () => progression,
      () => ctx.requestSave(),
      () => sponsors.deal?.firm.id ?? null,
    );
    ctx.services.provide(GarageService, store);
    ctx.saves.add({ id: 'garage', version: 1, dump: store.dump, load: store.load, reset: store.reset });
    registerGarageScreen(ctx, store);
  },
};
