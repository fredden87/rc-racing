import type { Slice } from '@/shared';
import { defineService } from '@/shared';
import { carById } from '@/features/cars';
import type { CarSetup } from '@/features/cars';

/** Workshop parts work on every car. Tyres a car comes with are always usable on that car. */
export type PartId = 'tires-pin' | 'tires-block' | 'tires-slick' | 'gear-set' | 'shock-kit';
export interface Part {
  readonly id: PartId;
  readonly name: string;
  readonly note: string;
  readonly price: number;
}

export interface Progression {
  readonly credits: number;
  ownsCar(carId: string): boolean;
  ownsLivery(carId: string, liveryId: string): boolean;
  ownsPart(part: PartId): boolean;
  /** Whether a setup only uses parts the player owns, given the car's own tyres. */
  allows(carId: string, setup: CarSetup): boolean;
  /** Each buy returns false and changes nothing when unaffordable or already owned. */
  buyCar(carId: string): boolean;
  buyLivery(carId: string, liveryId: string): boolean;
  buyPart(part: PartId): boolean;
  award(credits: number, reason: string): void;
  onChange(handler: () => void): () => void;
}
export const ProgressionService = defineService<Progression>('progression');

export const progressionSlice: Slice = {
  id: 'progression',
  register: (ctx) => {
    ctx.services.provide(ProgressionService, {
      credits: 0,
      ownsCar: (id) => carById(id).price === 0,
      ownsLivery: (id, l) => carById(id).liveries.some((x) => x.id === l && x.price === 0),
      ownsPart: () => false,
      allows: () => true,
      buyCar: () => false,
      buyLivery: () => false,
      buyPart: () => false,
      award: () => undefined,
      onChange: () => () => undefined,
    });
  },
};
