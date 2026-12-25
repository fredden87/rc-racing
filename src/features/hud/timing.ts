/** What the timing screen knows beyond the session itself: gaps and consumption. */

export interface Gap {
  /** Whole laps behind the leader, 0 on the lead lap. */
  readonly laps: number;
  /** Seconds behind at the last gate this car passed, or more once the leader's time at its next gate is longer ago. */
  readonly seconds: number;
}

/** Two cars that follow each other in the order. */
export interface Chase extends Gap {
  /** Seconds the gap grew over the last lap, negative while it shrinks, null before both have a lap to compare. */
  readonly trend: number | null;
}

export interface GapBook {
  /** A car passed its next timing gate at this time on its clock. */
  pass(index: number, clock: number): void;
  /** Null until the car has passed a gate, or while it is ahead of the leader's record. */
  gap(index: number, leader: number, now: number): Gap | null;
  /** The same between any two cars, with what became of it since the same gate a lap ago. */
  chase(rear: number, front: number, now: number): Chase | null;
}

export const createGapBook = (gatesPerLap: number): GapBook => {
  const times: number[][] = [];
  const book: GapBook = {
    pass: (index, clock) => {
      (times[index] ??= []).push(clock);
    },
    chase: (rear, front, now) => {
      const gap = book.gap(rear, front, now);
      if (!gap) return null;
      const at = (times[rear]?.length ?? 0) - 1 - gatesPerLap;
      const mine = times[rear]?.[at];
      const theirs = times[front]?.[at];
      // Whoever was in front a lap ago: a gap that has changed sides has grown from below nothing.
      return { ...gap, trend: gap.laps > 0 || mine === undefined || theirs === undefined ? null : gap.seconds - (mine - theirs) };
    },
    gap: (index, leader, now) => {
      const mine = times[index];
      const theirs = times[leader];
      if (!mine || !theirs || mine.length === 0 || mine.length > theirs.length) return null;
      const at = mine.length - 1;
      // A car still short of its next gate is at least as far behind as the leader's passing there is ago.
      const waiting = now - (theirs[at + 1] ?? now);
      return {
        laps: Math.floor((theirs.length - mine.length) / gatesPerLap),
        seconds: Math.max(0, (mine[at] ?? 0) - (theirs[at] ?? 0), waiting),
      };
    },
  };
  return book;
};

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
