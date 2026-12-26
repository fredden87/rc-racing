import { describe, expect, it } from 'vitest';
import type { CarSpec } from '@/features/cars';
import { carById, CARS, defaultSetup } from '@/features/cars';
import { MASKS, maskSource } from './masks';
import { createGarageStore, DEFAULT_NUMBER } from './store';

/** A player who owns the free car and whatever the test hands them. */
const player = () => {
  const cars = new Set<string>();
  const liveries = new Set<string>();
  let parts = false;
  return {
    buyCar: (id: string) => cars.add(id),
    buyLivery: (car: string, livery: string) => liveries.add(`${car}/${livery}`),
    buyParts: () => {
      parts = true;
    },
    ownership: {
      ownsCar: (id: string) => carById(id).price === 0 || cars.has(id),
      ownsLivery: (car: string, id: string) => carById(car).liveries.some((l) => l.id === id && (l.price === 0 || liveries.has(`${car}/${id}`))),
      ownsPart: () => parts,
      allows: (car: string, s: { tire: string; gearing: number; stiffness: number; rideHeight: number }) =>
        parts || (s.tire === carById(car).defaultTire && s.gearing === 0 && s.stiffness === 0 && s.rideHeight === 0),
    },
  };
};

const garage = () => {
  const p = player();
  let changes = 0;
  const store = createGarageStore(
    () => p.ownership,
    () => changes++,
  );
  return { p, store, changes: () => changes };
};

const free = CARS.find((c) => c.price === 0) ?? CARS[0]!;
const locked = CARS.find((c) => c.price > 0) ?? CARS[1]!;
const dear = free.liveries.find((l) => l.price > 0) ?? free.liveries[1]!;

describe('drag brake', () => {
  it('is free to set, survives a save and is off in saves from before it existed', () => {
    const { store } = garage();
    expect(store.setSetup(free.id, { ...defaultSetup(free), dragBrake: 1 })).toBe(true);
    const data = JSON.parse(JSON.stringify(store.dump())) as { cars: Record<string, { setup: Record<string, unknown> }> };
    const other = garage().store;
    other.load(data);
    expect(other.forCar(free.id).setup.dragBrake).toBe(1);
    delete data.cars[free.id]?.setup['dragBrake'];
    other.load(data);
    expect(other.forCar(free.id).setup.dragBrake).toBe(0);
  });
});

describe('sponsor stickers', () => {
  it('are on every car while a deal runs, and never kept with the paint', () => {
    let brand: 'owl' | null = 'owl';
    const store = createGarageStore(
      () => player().ownership,
      () => undefined,
      () => brand,
    );
    const { look } = store.forCar(free.id);
    expect(look.sponsor).toBe('owl');
    store.setLook(free.id, { ...look, number: 12 });
    expect(JSON.stringify(store.dump())).not.toContain('owl');
    brand = null;
    expect(store.forCar(free.id).look).toEqual({ livery: look.livery, custom: null, number: 12 });
  });
});

describe('selection rules', () => {
  it('starts with the free car, electric, kit setup and number 7', () => {
    const { store } = garage();
    expect(store.selected).toEqual({
      carId: free.id,
      power: 'electric',
      setup: defaultSetup(free),
      look: { livery: free.liveries[0]?.id, custom: null, number: DEFAULT_NUMBER },
    });
  });

  it('only lets an owned car be raced', () => {
    const { p, store, changes } = garage();
    expect(store.select(locked.id)).toBe(false);
    expect(store.selected.carId).toBe(free.id);
    p.buyCar(locked.id);
    expect(store.select(locked.id)).toBe(true);
    expect(store.selected.carId).toBe(locked.id);
    expect(changes()).toBe(1);
  });

  it('remembers power type and number per car, locked ones included', () => {
    const { store } = garage();
    store.setPower(locked.id, 'nitro');
    store.setLook(locked.id, { ...store.forCar(locked.id).look, number: 63 });
    expect(store.forCar(locked.id).power).toBe('nitro');
    expect(store.forCar(locked.id).look.number).toBe(63);
    expect(store.forCar(free.id).power).toBe('electric');
  });

  it('refuses locked parts and liveries until they are owned', () => {
    const { p, store } = garage();
    const setup = { ...defaultSetup(free), gearing: 0.5 };
    expect(store.setSetup(free.id, setup)).toBe(false);
    expect(store.setLook(free.id, { ...store.forCar(free.id).look, livery: dear.id })).toBe(false);
    p.buyParts();
    p.buyLivery(free.id, dear.id);
    expect(store.setSetup(free.id, setup)).toBe(true);
    expect(store.setLook(free.id, { ...store.forCar(free.id).look, livery: dear.id })).toBe(true);
    expect(store.selected.setup.gearing).toBe(0.5);
    expect(store.selected.look.livery).toBe(dear.id);
  });

  it('lends the mask of an owned livery to every car', () => {
    const { p, store } = garage();
    const other = CARS.find((c) => c.price > 0 && c.liveries[0]?.pattern !== dear.pattern) as CarSpec;
    const masked = (id: string) => store.setLook(id, { ...store.forCar(id).look, mask: dear.pattern });
    // One colour needs no mask, and that of the car's own livery comes with it.
    expect(store.setLook(free.id, { ...store.forCar(free.id).look, mask: 'plain' })).toBe(true);
    expect(store.setLook(free.id, { ...store.forCar(free.id).look, mask: free.liveries[0]?.pattern ?? null })).toBe(true);
    expect(masked(free.id)).toBe(false);
    p.buyCar(other.id);
    p.buyLivery(free.id, dear.id);
    expect(masked(other.id)).toBe(true);
    const again = createGarageStore(() => p.ownership);
    again.load(JSON.parse(JSON.stringify(store.dump())));
    expect(again.forCar(other.id).look.mask).toBe(dear.pattern);
    // Without the livery it is gone, whatever the file says.
    const poor = garage().store;
    poor.load(JSON.parse(JSON.stringify(store.dump())));
    expect(poor.forCar(other.id).look.mask).toBeUndefined();
  });

  it('dyes the wheels for nothing, keeps them in the save and refuses a dye it does not know', () => {
    const { store } = garage();
    expect(store.setLook(free.id, { ...store.forCar(free.id).look, rims: 'orange' })).toBe(true);
    const saved = JSON.stringify(store.dump());
    const again = garage().store;
    again.load(JSON.parse(saved));
    expect(again.forCar(free.id).look.rims).toBe('orange');
    expect(() => garage().store.load(JSON.parse(saved.replace('"orange"', '"plaid"')))).toThrow('bad wheels');
  });

  it('puts the light kit on any car once it is bought, and keeps it in the save', () => {
    const { p, store } = garage();
    const lit = { ...store.forCar(free.id).look, lights: true };
    expect(store.setLook(free.id, lit)).toBe(false);
    p.buyParts();
    expect(store.setLook(free.id, lit)).toBe(true);
    const again = createGarageStore(() => p.ownership);
    again.load(JSON.parse(JSON.stringify(store.dump())));
    expect(again.forCar(free.id).look.lights).toBe(true);
    // Nobody lights up without having paid.
    const poor = garage().store;
    poor.load(JSON.parse(JSON.stringify(store.dump())));
    expect(poor.forCar(free.id).look.lights).toBeUndefined();
  });

  it('names a livery for every mask', () => {
    for (const { id } of MASKS.filter((m) => m.id !== 'plain')) {
      for (const c of CARS) expect(maskSource(id, c.id)?.livery.pattern).toBe(id);
      for (const c of CARS) if (c.liveries.some((l) => l.pattern === id)) expect(maskSource(id, c.id)?.car).toBe(c);
    }
  });
});

describe('saved data', () => {
  const saved = (over: Record<string, unknown> = {}, look: Record<string, unknown> = {}) => ({
    selected: free.id,
    cars: {
      [free.id]: {
        power: 'nitro',
        setup: defaultSetup(free),
        look: { livery: free.liveries[0]?.id, custom: { base: '#102030', accent: '#ffffff', trim: '#000000' }, number: 12, ...look },
        ...over,
      },
    },
  });

  it('survives a round trip', () => {
    const { store } = garage();
    store.load(saved());
    const again = garage().store;
    again.load(JSON.parse(JSON.stringify(store.dump())));
    expect(again.selected).toEqual(store.selected);
    expect(again.selected.power).toBe('nitro');
    expect(again.selected.look.number).toBe(12);
  });

  it.each([
    ['nothing', null],
    ['a list', []],
    ['an unknown car in front', { selected: 'nope', cars: {} }],
    ['a bad power type', saved({ power: 'steam' })],
    ['a setup out of range', saved({ setup: { ...defaultSetup(free), gearing: 4 } })],
    ['an unknown tyre', saved({ setup: { ...defaultSetup(free), tire: 'snow' } })],
    ['a bad number', saved({}, { number: 100 })],
    ['a bad colour', saved({}, { custom: { base: 'red', accent: '#ffffff', trim: '#000000' } })],
    ['an unknown mask', saved({}, { mask: 'camouflage' })],
    ['an unknown livery', saved({}, { livery: 'nope' })],
  ])('rejects %s and keeps what it had', (_name, data) => {
    const { store } = garage();
    store.setPower(free.id, 'nitro');
    const before = store.dump();
    expect(() => store.load(data)).toThrow();
    expect(store.dump()).toEqual(before);
  });

  it('skips cars this build does not have', () => {
    const { store } = garage();
    store.load({ selected: free.id, cars: { ghost: { anything: true } } });
    expect(store.selected.carId).toBe(free.id);
  });

  it('never hands out what is not owned, whatever the file says', () => {
    const { store } = garage();
    const data = saved({ setup: { ...defaultSetup(free), stiffness: 1 } }, { livery: dear.id });
    store.load({ ...data, selected: locked.id });
    expect(store.selected.carId).toBe(free.id);
    expect(store.selected.setup.stiffness).toBe(0);
    expect(store.selected.look.livery).toBe(free.liveries[0]?.id);
  });

  it('goes back to a fresh garage on reset', () => {
    const { store } = garage();
    store.load(saved());
    store.reset();
    expect(store.selected.power).toBe('electric');
    expect(store.selected.look.custom).toBeNull();
  });
});
