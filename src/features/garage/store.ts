import type { BrandId } from '@/shared';
import { clamp } from '@/shared';
import type { CarLook, CarSetup, CarSpec } from '@/features/cars';
import { carById, CARS, defaultSetup, RIMS } from '@/features/cars';
import type { PowerType } from '@/features/powertrain';
import type { Progression } from '@/features/progression';
import { TIRES } from '@/features/surfaces';
import { MASKS, ownsMask } from './masks';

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
  /** Makes an owned car the one to race. */
  select(carId: string): boolean;
  /** Every car comes with both kinds of power; this picks the one to race. */
  setPower(carId: string, power: PowerType): void;
  /** Refused when the setup needs parts the player does not own. */
  setSetup(carId: string, setup: CarSetup): boolean;
  onChange(handler: () => void): () => void;
}

/** What the garage screen and the save file need on top of what other slices see. */
export interface GarageStore extends Garage {
  /** Refused when the livery, the mask or the light kit is not owned. Colours and number are free. */
  setLook(carId: string, look: CarLook): boolean;
  dump(): unknown;
  /** Throws on malformed data and then changes nothing. */
  load(data: unknown): void;
  reset(): void;
}

export const DEFAULT_NUMBER = 7;

type Ownership = Pick<Progression, 'ownsCar' | 'ownsLivery' | 'ownsPart' | 'allows'>;

interface Kept {
  readonly power: PowerType;
  readonly setup: CarSetup;
  readonly look: CarLook;
}

const starter = (): string => (CARS.find((c) => c.price === 0) ?? (CARS[0] as CarSpec)).id;

const fresh = (spec: CarSpec): Kept => ({
  power: 'electric',
  setup: defaultSetup(spec),
  look: { livery: spec.liveries[0]?.id ?? '', custom: null, number: DEFAULT_NUMBER },
});

const record = (v: unknown, what: string): Record<string, unknown> => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Error(`garage: bad ${what}`);
  return v as Record<string, unknown>;
};

const slider = (v: unknown, what: string): number => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < -1 || v > 1) throw new Error(`garage: bad ${what}`);
  return v;
};

const colour = (v: unknown): string => {
  if (typeof v !== 'string' || !/^#[0-9a-f]{6}$/i.test(v)) throw new Error('garage: bad colour');
  return v;
};

const later = (v: unknown, what: string): number => (v === undefined ? 0 : slider(v, what));

const parseSetup = (v: unknown): CarSetup => {
  const s = record(v, 'setup');
  const tire = TIRES.find((t) => t.id === s['tire']);
  if (!tire) throw new Error('garage: bad tyre');
  return {
    tire: tire.id,
    gearing: slider(s['gearing'], 'gearing'),
    stiffness: slider(s['stiffness'], 'stiffness'),
    rideHeight: slider(s['rideHeight'], 'ride height'),
    // Saves from before these could be set.
    dragBrake: later(s['dragBrake'], 'drag brake'),
    timing: later(s['timing'], 'timing'),
    needle: later(s['needle'], 'needle'),
  };
};

const parseLook = (v: unknown, spec: CarSpec): CarLook => {
  const l = record(v, 'look');
  const livery = spec.liveries.find((x) => x.id === l['livery']);
  if (!livery) throw new Error('garage: bad livery');
  const number = l['number'];
  if (typeof number !== 'number' || !Number.isInteger(number) || number < 0 || number > 99) throw new Error('garage: bad number');
  let custom: CarLook['custom'] = null;
  if (l['custom'] !== null) {
    const c = record(l['custom'], 'colours');
    custom = { base: colour(c['base']), accent: colour(c['accent']), trim: colour(c['trim']) };
  }
  // Saves from before there were masks have none.
  const mask = l['mask'] ?? null;
  const dye = l['rims'] ?? null;
  const rims = RIMS.find((r) => r.id === dye);
  if (dye !== null && !rims) throw new Error('garage: bad wheels');
  const lights = l['lights'] === true ? { lights: true } : {};
  const extras = { ...(rims ? { rims: rims.id } : {}), ...lights };
  if (mask === null) return { livery: livery.id, custom, number, ...extras };
  const known = MASKS.find((m) => m.id === mask);
  if (!known) throw new Error('garage: bad mask');
  return { livery: livery.id, custom, mask: known.id, number, ...extras };
};

/** `sponsor` is whose stickers the player's cars wear today. It goes with the deal, not with the car, so it is never kept here. */
export const createGarageStore = (owned: () => Ownership, changed: () => void = () => undefined, sponsor: () => BrandId | null = () => null): GarageStore => {
  let chosen = starter();
  let cars = new Map<string, Kept>();
  const handlers = new Set<() => void>();

  const notify = (): void => {
    for (const h of [...handlers]) h();
  };
  const touched = (): void => {
    notify();
    changed();
  };
  const kept = (spec: CarSpec): Kept => cars.get(spec.id) ?? fresh(spec);

  /** The stored choices, with anything no longer owned swapped for what comes with the car. */
  const forCar = (carId: string): Loadout => {
    const spec = carById(carId);
    const k = kept(spec);
    const own = owned();
    const plain = defaultSetup(spec);
    const usable = <K extends keyof CarSetup>(key: K): CarSetup[K] => (own.allows(carId, { ...plain, [key]: k.setup[key] }) ? k.setup[key] : plain[key]);
    const setup: CarSetup = { tire: usable('tire'), gearing: usable('gearing'), stiffness: usable('stiffness'), rideHeight: usable('rideHeight'), dragBrake: usable('dragBrake'), timing: usable('timing'), needle: usable('needle') };
    const livery = own.ownsLivery(carId, k.look.livery) ? k.look.livery : (spec.liveries[0]?.id ?? '');
    const { mask, lights, ...look } = k.look;
    const brand = sponsor();
    return { carId, power: k.power, setup, look: { ...look, livery, ...(mask && ownsMask(own, mask) ? { mask } : {}), ...(lights && own.ownsPart('light-kit') ? { lights } : {}), ...(brand ? { sponsor: brand } : {}) } };
  };

  const put = (carId: string, change: Partial<Kept>): void => {
    const spec = carById(carId);
    cars.set(carId, { ...kept(spec), ...change });
    touched();
  };

  return {
    get selected() {
      const own = owned();
      return forCar(own.ownsCar(chosen) ? chosen : starter());
    },
    forCar,
    onChange: (handler) => {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
    select: (carId) => {
      if (!owned().ownsCar(carId)) return false;
      if (chosen !== carId) {
        chosen = carId;
        touched();
      }
      return true;
    },
    setPower: (carId, power) => put(carId, { power }),
    setSetup: (carId, setup) => {
      if (!owned().allows(carId, setup)) return false;
      put(carId, {
        setup: {
          tire: setup.tire,
          gearing: clamp(setup.gearing, -1, 1),
          stiffness: clamp(setup.stiffness, -1, 1),
          rideHeight: clamp(setup.rideHeight, -1, 1),
          dragBrake: clamp(setup.dragBrake, -1, 1),
          timing: clamp(setup.timing, -1, 1),
          needle: clamp(setup.needle, -1, 1),
        },
      });
      return true;
    },
    setLook: (carId, look) => {
      if (!owned().ownsLivery(carId, look.livery)) return false;
      if (look.mask && !ownsMask(owned(), look.mask)) return false;
      if (look.lights && !owned().ownsPart('light-kit')) return false;
      const own: { -readonly [K in keyof CarLook]: CarLook[K] } = { ...look, number: clamp(Math.round(look.number) || 0, 0, 99) };
      delete own.sponsor;
      put(carId, { look: own });
      return true;
    },
    dump: () => ({ selected: chosen, cars: Object.fromEntries(cars) }),
    load: (data) => {
      const root = record(data, 'data');
      const selected = CARS.find((c) => c.id === root['selected']);
      if (!selected) throw new Error('garage: unknown selected car');
      const next = new Map<string, Kept>();
      for (const [id, value] of Object.entries(record(root['cars'], 'cars'))) {
        const spec = CARS.find((c) => c.id === id);
        // A car this build does not have is left behind rather than spoiling the rest.
        if (!spec) continue;
        const v = record(value, 'car');
        const power = v['power'];
        if (power !== 'electric' && power !== 'nitro') throw new Error('garage: bad power');
        next.set(id, { power, setup: parseSetup(v['setup']), look: parseLook(v['look'], spec) });
      }
      chosen = selected.id;
      cars = next;
      notify();
    },
    reset: () => {
      chosen = starter();
      cars = new Map();
      notify();
    },
  };
};
