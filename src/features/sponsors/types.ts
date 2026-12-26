import type { BrandId } from '@/shared';
import { defineService } from '@/shared';
import type { Driven, Entered, Firm } from './firms';

/** A deal that runs. */
export interface Deal {
  readonly firm: Firm;
  /** Index in `LEVELS`. */
  readonly level: number;
  /** Mains that counted so far, and how many of them were good. */
  readonly raced: number;
  readonly good: number;
  /** Whom it names, for firms that ask for a rival. */
  readonly rival: string;
}

/** What a firm has to say to the player today. */
export interface Offer {
  readonly firm: Firm;
  readonly level: number;
  /** Credits for a good main and for meeting the deal, at this level. */
  readonly pay: number;
  readonly bonus: number;
  readonly task: string;
  /** Deals met with this firm. */
  readonly met: number;
  /** Whether the player stands high enough on the club ranking. */
  readonly open: boolean;
}

/** What the last main did for the deal. */
export interface Outcome {
  readonly brand: BrandId;
  readonly kind: 'good' | 'missed' | 'met' | 'over' | 'uncounted';
  readonly text: string;
}

/** How the race that runs stands for the deal. */
export interface Watch {
  readonly brand: BrandId;
  readonly brief: string;
  /** 'on' if it ended now, it would be a good one. 'off': not yet. 'gone': no more today. */
  readonly state: 'on' | 'off' | 'gone';
}

export interface Sponsors {
  readonly deal: Deal | null;
  readonly offers: readonly Offer[];
  /** Null when there was no deal, or no main. */
  readonly last: Outcome | null;
  /** False when a deal runs already or the firm is not interested yet. */
  sign(id: BrandId): boolean;
  /** Ends the deal. Costs nothing but what it would have paid. */
  leave(): void;
  /** Why this main would not count for the deal, or null. */
  outside(race: Entered): string | null;
  /** The race as it stands, with the results so far. Null where it does not count. */
  watch(race: Driven): Watch | null;
  onChange(handler: () => void): () => void;
}
export const SponsorService = defineService<Sponsors>('sponsors');
