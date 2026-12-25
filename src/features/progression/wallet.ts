import type { SaveSection } from '@/shared';
import type { CarSetup } from '@/features/cars';
import { CARS } from '@/features/cars';
import type { BadgeId } from './badges';
import { badgeLine, BADGES } from './badges';
import { PARTS } from './parts';
import type { LineItem, PartId, Progression } from './types';

export const STARTING_CREDITS = 300;
const MAX_CREDITS = 999_999_999;

export interface Wallet {
  readonly service: Progression;
  readonly section: SaveSection;
  /** Pays several lines at once. */
  pay(items: readonly LineItem[]): void;
  /** Notes a finished race at this track. True the first time. */
  visit(trackId: string): boolean;
  /** Different tracks with a finished race. */
  readonly visited: number;
  /** Hands out the badges the player does not have yet, and returns those. */
  honour(ids: readonly BadgeId[]): BadgeId[];
}

export interface WalletHooks {
  paid(items: readonly LineItem[], balance: number): void;
  /** Something worth saving changed. */
  changed(): void;
}

const strings = (v: unknown, name: string): string[] => {
  if (!Array.isArray(v) || !v.every((x): x is string => typeof x === 'string' && x.length < 80)) throw new Error(`bad ${name}`);
  return v;
};

/** Credits and everything bought with them. */
export const createWallet = (hooks: WalletHooks): Wallet => {
  let credits = STARTING_CREDITS;
  let cars = new Set<string>();
  let liveries = new Set<string>();
  let parts = new Set<PartId>();
  let tracks = new Set<string>();
  let badges = new Set<BadgeId>();
  const handlers = new Set<() => void>();

  const notify = (): void => {
    for (const h of [...handlers]) h();
  };
  const changed = (): void => {
    notify();
    hooks.changed();
  };
  const carOf = (id: string) => CARS.find((c) => c.id === id);
  const ownsCar = (id: string): boolean => {
    const car = carOf(id);
    return car !== undefined && (car.price === 0 || cars.has(id));
  };
  const ownsLivery = (carId: string, liveryId: string): boolean => {
    const livery = carOf(carId)?.liveries.find((l) => l.id === liveryId);
    return livery !== undefined && (livery.price === 0 || liveries.has(`${carId}/${liveryId}`));
  };
  const ownsPart = (id: PartId): boolean => parts.has(id);
  const spend = (price: number, take: () => void): boolean => {
    if (price > credits) return false;
    credits -= price;
    take();
    changed();
    return true;
  };
  const pay = (items: readonly LineItem[]): void => {
    const lines = items.filter((i) => Number.isFinite(i.amount) && Math.round(i.amount) > 0).map((i) => ({ label: i.label, amount: Math.round(i.amount) }));
    if (lines.length === 0) return;
    credits = Math.min(MAX_CREDITS, lines.reduce((sum, l) => sum + l.amount, credits));
    hooks.paid(lines, credits);
    changed();
  };

  const honour = (ids: readonly BadgeId[]): BadgeId[] => {
    const fresh = ids.filter((id) => !badges.has(id));
    for (const id of fresh) badges.add(id);
    if (fresh.length > 0) changed();
    return fresh;
  };

  const service: Progression = {
    get credits() {
      return credits;
    },
    ownsCar,
    ownsLivery,
    ownsPart,
    hasBadge: (id) => badges.has(id),
    allows: (carId: string, setup: CarSetup) => {
      const car = carOf(carId);
      if (!car) return false;
      if (setup.tire !== car.defaultTire && !ownsPart(`tires-${setup.tire}`)) return false;
      if (setup.gearing !== 0 && !ownsPart('gear-set')) return false;
      return (setup.stiffness === 0 && setup.rideHeight === 0) || ownsPart('shock-kit');
    },
    buyCar: (id) => {
      const car = carOf(id);
      return car !== undefined && !ownsCar(id) && spend(car.price, () => cars.add(id));
    },
    buyLivery: (carId, liveryId) => {
      const livery = carOf(carId)?.liveries.find((l) => l.id === liveryId);
      return livery !== undefined && !ownsLivery(carId, liveryId) && spend(livery.price, () => liveries.add(`${carId}/${liveryId}`));
    },
    buyPart: (id) => {
      const part = PARTS.find((p) => p.id === id);
      return part !== undefined && !ownsPart(id) && spend(part.price, () => parts.add(id));
    },
    award: (amount, reason) => pay([{ label: reason, amount }]),
    honour: (id) => pay(honour([id]).map(badgeLine)),
    onChange: (h) => {
      handlers.add(h);
      return () => handlers.delete(h);
    },
  };

  const section: SaveSection = {
    id: 'progression',
    version: 1,
    dump: () => ({ credits, cars: [...cars], liveries: [...liveries], parts: [...parts], tracks: [...tracks], badges: [...badges] }),
    load: (data) => {
      if (typeof data !== 'object' || data === null) throw new Error('progression must be an object');
      const source = data as Record<string, unknown>;
      const money = source['credits'];
      if (typeof money !== 'number' || !Number.isInteger(money) || money < 0 || money > MAX_CREDITS) throw new Error('bad credits');
      const savedCars = strings(source['cars'], 'cars');
      const savedLiveries = strings(source['liveries'], 'liveries');
      const savedParts = strings(source['parts'], 'parts');
      const savedTracks = strings(source['tracks'], 'tracks');
      // Saves from before there were badges have none.
      const savedBadges = strings(source['badges'] ?? [], 'badges');
      credits = money;
      // Ids this build does not know are kept: they may come back.
      cars = new Set(savedCars);
      liveries = new Set(savedLiveries);
      parts = new Set(savedParts.filter((p): p is PartId => PARTS.some((x) => x.id === p)));
      tracks = new Set(savedTracks);
      badges = new Set(savedBadges.filter((b): b is BadgeId => BADGES.some((x) => x.id === b)));
      notify();
    },
    reset: () => {
      credits = STARTING_CREDITS;
      cars = new Set();
      liveries = new Set();
      parts = new Set();
      tracks = new Set();
      badges = new Set();
      notify();
    },
  };

  return {
    service,
    section,
    pay,
    visit: (trackId) => {
      if (tracks.has(trackId)) return false;
      tracks.add(trackId);
      hooks.changed();
      return true;
    },
    get visited() {
      return tracks.size;
    },
    honour,
  };
};
