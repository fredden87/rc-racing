/** What the timing screen knows beyond the session itself: consumption, orders and calls. */
import type { Competitor } from '@/features/race';

export interface EnergyBook {
  /** The car crossed the line with this much fuel or charge left, 0..1. */
  lineCrossed(energy: number): void;
  /** After a pit stop the running lap says nothing about consumption. */
  serviced(): void;
  /** Laps the remaining energy is good for, null before the first measured lap. */
  lapsLeft(energy: number): number | null;
}

export const createEnergyBook = (): EnergyBook => {
  let before: number | null = null;
  const used: number[] = [];
  return {
    lineCrossed: (energy) => {
      if (before !== null && before - energy > 0.002) {
        used.push(before - energy);
        if (used.length > 3) used.shift();
      }
      before = energy;
    },
    serviced: () => {
      before = null;
    },
    lapsLeft: (energy) => (used.length === 0 ? null : (energy * used.length) / used.reduce((a, b) => a + b, 0)),
  };
};

/**
 * Whether to call the car in. `lapsToGo` is what is left of the race, null when it has no end. A car
 * that will reach the flag anyway is left alone.
 */
export const needsStop = (energy: number, lapsLeft: number | null, lapsToGo: number | null): boolean => {
  const low = energy < 0.14 || (lapsLeft !== null && lapsLeft < 1.7);
  if (!low) return false;
  if (lapsToGo === null) return true;
  return lapsLeft === null ? lapsToGo > 1 : lapsToGo > lapsLeft - 0.15;
};

/** What to tell a driver whose tank is being filled: how far the fuel goes by now, and that the throttle ends the stop. */
export const fillState = (lapsLeft: number | null, lapsToGo: number | null): { text: string; enough: boolean } => {
  if (lapsLeft === null) return { text: 'Refuelling. Throttle to go', enough: false };
  if (lapsToGo === null) return { text: `Fuel for ${Math.floor(lapsLeft)} laps. Throttle to go`, enough: false };
  if (lapsLeft > lapsToGo + 0.5) return { text: 'Enough to the flag. Throttle to go', enough: true };
  const need = Math.ceil(lapsToGo);
  return { text: `Fuel for ${Math.floor(lapsLeft)} of ${need} ${need === 1 ? 'lap' : 'laps'}`, enough: false };
};

/** The same when the crew changes the tyres after it. */
export const tyreState = (fill: string, tire: string, energy: number): string =>
  energy > 0.99 ? `${tire} tyres going on` : `${fill.replace('. Throttle to go', '')}, then ${tire.toLowerCase()} tyres`;

/** The same when it straightens arms. */
export const repairState = (fill: string): string => `${fill.replace('. Throttle to go', '').replace(': new pack going in', '')}, then the bent arms`;

const CORNERS = ['Front left', 'Front right', 'Rear left', 'Rear right'];
/** Which arm of a car is bent, or how many are. Empty when all are straight. */
export const bentState = (wheels: readonly { readonly bend: number }[]): string => {
  const bent = wheels.flatMap((w, i) => (w.bend > 0 ? [CORNERS[i] ?? ''] : []));
  return bent.length > 1 ? `${bent.length} bent` : (bent[0] ?? '');
};

/** What a line of the timing board has room for, letters. */
const ROOM = 10;

/** By surname, as on a timing screen, cut short if need be. A number is none: "Player 2" stays whole. */
export const shortName = ({ entry: { name } }: { readonly entry: { readonly name: string } }): string => {
  const last = / \D+$/.test(name) ? name.slice(name.lastIndexOf(' ') + 1) : name;
  return last.length > ROOM ? `${last.slice(0, ROOM - 1)}.` : last;
};

/** 125 -> "2:05". */
export const formatClock = (seconds: number): string => {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** The order of a practice: the quickest lap first, who has none yet at the end. */
export const byBestLap = <C extends { readonly bestLap: number | null; readonly index: number }>(a: C, b: C): number =>
  a.bestLap === b.bestLap ? a.index - b.index : (a.bestLap ?? Infinity) - (b.bestLap ?? Infinity);

/** Seconds a place has to hold before it is called out: cars side by side swap it many times. */
const SETTLED = 0.6;

export interface PlaceCaller {
  /** The place to call out now, once it has settled, or null. */
  step(place: number, dt: number): { readonly place: number; readonly up: boolean } | null;
  /** Takes the place as known, without a call. */
  know(place: number): void;
  /** Whether the place last called is no longer the one the car is in. */
  readonly stale: boolean;
}

export const createPlaceCaller = (first: number): PlaceCaller => {
  let known = first;
  let seen = first;
  let held = 0;
  return {
    know: (place) => {
      known = seen = place;
      held = 0;
    },
    step: (place, dt) => {
      held = place === seen ? held + dt : 0;
      seen = place;
      if (place === known || held < SETTLED) return null;
      const up = place < known;
      known = place;
      return { place, up };
    },
    get stale() {
      return seen !== known;
    },
  };
};

/** In a knockout: the car that will be out at the end of this lap as things stand. Null on the first lap, when nobody goes, and once one is left. */
export const lastIn = (competitors: readonly Competitor[]): Competitor | null => {
  let last: Competitor | null = null;
  let running = 0;
  for (const c of competitors) {
    if (c.finished) continue;
    running++;
    if (!last || c.place > last.place) last = c;
  }
  return last && running > 1 && last.lap >= 1 ? last : null;
};
