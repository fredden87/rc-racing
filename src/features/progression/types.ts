import { defineEvent, defineService } from '@/shared';
import type { CarSetup } from '@/features/cars';
import type { BadgeId } from './badges';

/** Workshop parts work on every car. Tyres a car comes with are always usable on that car. */
export type PartId = 'tires-pin' | 'tires-block' | 'tires-slick' | 'gear-set' | 'shock-kit' | 'light-kit';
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
  hasBadge(id: BadgeId): boolean;
  /** Whether a setup only uses parts the player owns, given the car's own tyres. */
  allows(carId: string, setup: CarSetup): boolean;
  /** Each buy returns false and changes nothing when unaffordable or already owned. */
  buyCar(carId: string): boolean;
  buyLivery(carId: string, liveryId: string): boolean;
  buyPart(part: PartId): boolean;
  award(credits: number, reason: string): void;
  /** Hands out a badge won off the track, with its prize. Nothing happens if the player has it. */
  honour(id: BadgeId): void;
  onChange(handler: () => void): () => void;
}
export const ProgressionService = defineService<Progression>('progression');

/** One line of the pay slip. */
export interface LineItem {
  readonly label: string;
  readonly amount: number;
}
/** Credits were paid out, with the reasons, for the results screen. */
export const CreditsEarned = defineEvent<{ items: readonly LineItem[]; total: number; balance: number }>('progression.earned');

/** A driver on the club ranking. */
export interface Ranked {
  readonly name: string;
  readonly number: number | null;
  readonly isPlayer: boolean;
  readonly points: number;
  /** Mains against the player, and how many of those the player finished ahead of them. For the player: all mains. */
  readonly met: number;
  readonly beaten: number;
}
/** What the last race did to the player's place. */
export interface RankingMove {
  readonly from: number;
  readonly to: number;
  readonly points: number;
  readonly passed: readonly string[];
  readonly lostTo: readonly string[];
}
export interface ClubRanking {
  /** Best first. */
  readonly table: readonly Ranked[];
  /** Mains that counted. */
  readonly races: number;
  /** Null when the last race did not count. */
  readonly last: RankingMove | null;
}
export const RankingService = defineService<ClubRanking>('ranking');
