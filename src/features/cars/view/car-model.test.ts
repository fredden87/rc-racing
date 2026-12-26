import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createBarrierField, createHeightGrid, FIXED_DT } from '@/shared';
import type { PowerType } from '@/features/powertrain';
import { buildCar, defaultSetup, vehicleParams } from '../build';
import { CARS, CRAWLER, DRIFTER } from '../catalog';
import { RIMS } from '../paint';
import type { CarSetup, CarSpec, RimDye } from '../types';
import { carDims } from './dims';
import { createCarModel } from './car-model';

/** Paint is drawn on a 2D canvas, which node lacks: swallow the calls. */
const canvas = (): unknown => {
  const context = new Proxy(
    {},
    {
      get: () => () => ({ addColorStop: () => undefined }),
      set: () => true,
    },
  );
  return { width: 0, height: 0, getContext: () => context };
};

beforeAll(() => {
  vi.stubGlobal('document', { createElement: canvas });
});
afterAll(() => {
  vi.unstubAllGlobals();
});

const POWERS: readonly PowerType[] = ['electric', 'nitro'];
const cases = [...CARS, CRAWLER, DRIFTER].flatMap((spec) => POWERS.map((power) => ({ name: `${spec.name} ${power}`, spec, power })));

const model = (spec: CarSpec, power: PowerType, quality: 'low' | 'high', setup: CarSetup = defaultSetup(spec)) =>
  createCarModel(spec, power, { livery: spec.liveries[0]?.id ?? '', custom: null, number: 42 }, setup, quality);

/** Triangles and draw calls of the close-up version. */
const cost = (group: THREE.Group): { triangles: number; calls: number } => {
  const lod = group.children[0] as THREE.LOD;
  let triangles = 0;
  let calls = 0;
  lod.levels[0]?.object.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const g = o.geometry as THREE.BufferGeometry;
    const count = g.index ? g.index.count : g.getAttribute('position').count;
    triangles += (count / 3) * (o instanceof THREE.InstancedMesh ? o.count : 1);
    calls++;
  });
  return { triangles, calls };
};

const allFinite = (group: THREE.Group): boolean => {
  let ok = true;
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const a = (o.geometry as THREE.BufferGeometry).getAttribute('position').array;
    for (let i = 0; i < a.length; i++) ok &&= Number.isFinite(a[i] as number);
    if (o instanceof THREE.InstancedMesh) for (const v of o.instanceMatrix.array) ok &&= Number.isFinite(v);
  });
  return ok;
};

/** Triangles of the paint that lie on a single point or line of the livery. */
const flatPaint = (group: THREE.Group): number => {
  let flat = 0;
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshPhysicalMaterial) || !o.material.map) return;
    const g = o.geometry as THREE.BufferGeometry;
    const uv = g.getAttribute('uv');
    const at = (i: number): number => g.index?.getX(i) ?? i;
    const count = g.index ? g.index.count : uv.count;
    for (let i = 0; i < count; i += 3) {
      const [a, b, c] = [at(i), at(i + 1), at(i + 2)] as const;
      if (uv.getX(a) === uv.getX(b) && uv.getX(b) === uv.getX(c) && uv.getY(a) === uv.getY(b) && uv.getY(b) === uv.getY(c)) flat++;
    }
  });
  return flat;
};

/** Where wheel `i` is drawn: the tyres are the first instanced mesh of the close-up version. */
const wheelMatrix = (group: THREE.Group, i: number): THREE.Matrix4 => {
  const lod = group.children[0] as THREE.LOD;
  const tyres = lod.levels[0]?.object.children.find((o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh);
  if (!tyres) throw new Error('no tyres');
  const m = new THREE.Matrix4();
  tyres.getMatrixAt(i, m);
  return m;
};
const wheelCentre = (group: THREE.Group, i: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(wheelMatrix(group, i));
/** Which way its axle points. */
const axleOf = (group: THREE.Group, i: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixColumn(wheelMatrix(group, i), 0).normalize();

describe.each(cases)('$name model', ({ spec, power }) => {
  it('stays inside the budget and is made of real numbers', () => {
    for (const [quality, limit] of [['high', 60_000], ['low', 25_000]] as const) {
      const car = model(spec, power, quality);
      const { triangles, calls } = cost(car.group);
      expect(triangles).toBeLessThan(limit);
      expect(calls).toBeLessThanOrEqual(25);
      expect(allFinite(car.group)).toBe(true);
      car.dispose();
    }
  });

  it('has no triangle on a single point of the livery, which some drivers cannot filter', () => {
    const car = model(spec, power, 'high');
    expect(flatPaint(car.group)).toBe(0);
    car.dispose();
  });

  it('keeps plain and instanced meshes on separate materials, so no shader is worked out again in mid-race', () => {
    const car = model(spec, power, 'low');
    const plain = new Set<unknown>();
    const instanced = new Set<unknown>();
    car.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      (o instanceof THREE.InstancedMesh ? instanced : plain).add(o.material);
      if (o instanceof THREE.InstancedMesh && o.castShadow) expect(o.customDepthMaterial).toBeDefined();
    });
    expect(instanced.size).toBeGreaterThan(0);
    expect([...instanced].filter((m) => plain.has(m))).toEqual([]);
    car.dispose();
  });

  it('stands on its wheels and reports an exhaust only with an engine', () => {
    const car = model(spec, power, 'low');
    car.idle(0.1, 0);
    const p = vehicleParams(spec, power, defaultSetup(spec));
    expect(wheelCentre(car.group, 0).y).toBeCloseTo(p.wheelRadiusFront - p.cgHeight, 5);
    expect(wheelCentre(car.group, 2).y).toBeCloseTo(p.wheelRadiusRear - p.cgHeight, 5);
    expect(wheelCentre(car.group, 0).x).toBeGreaterThan(0);
    expect(wheelCentre(car.group, 1).x).toBeLessThan(0);
    if (power === 'nitro') {
      expect(car.exhaust?.z).toBeLessThan(0);
      expect(car.exhaust?.x).toBeLessThan(0);
    } else expect(car.exhaust).toBeNull();
    car.dispose();
  });

  it('follows the suspension of a driving car', () => {
    const ground = createHeightGrid(-5, -5, 0.1, 101, 101);
    const vehicle = buildCar(spec, power, defaultSetup(spec), ground, createBarrierField([]));
    vehicle.place(0, 0, 0);
    vehicle.powertrain.startWarm();
    vehicle.input.throttle = 0.5;
    vehicle.input.steer = 1;
    const car = model(spec, power, 'low');
    const pose = { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0, w: 1 } };
    for (let frame = 0; frame < 30; frame++) {
      for (let i = 0; i < 4; i++) vehicle.step(FIXED_DT);
      vehicle.readPose(1, pose);
      car.update(vehicle, pose, 4 * FIXED_DT);
    }
    const w = vehicle.wheels[0];
    expect(wheelCentre(car.group, 0).y).toBeCloseTo(w.mount.y + w.compression, 5);
    // A bent arm lets its wheel lean, which moves nothing else.
    vehicle.wheels[0].bend = 1;
    car.update(vehicle, pose, 0);
    expect(wheelCentre(car.group, 0).y).toBeCloseTo(w.mount.y + w.compression, 5);
    expect(axleOf(car.group, 0).y).toBeLessThan(-0.2);
    expect(Math.abs(axleOf(car.group, 1).y)).toBeLessThan(0.01);
    car.setDirt(0.7, [0.4, 0.2, 0.1]);
    car.scrape(0.3, 0.2, -0.2, 0.5);
    expect(allFinite(car.group)).toBe(true);
    car.dispose();
  });
});

it('every tyre, setup extreme and livery pattern builds', () => {
  for (const spec of CARS) {
    for (const tire of ['pin', 'block', 'slick'] as const)
      for (const rideHeight of [-1, 1]) {
        const car = model(spec, 'nitro', 'low', { tire, rideHeight, gearing: 1, stiffness: -1, dragBrake: 0, timing: 0, needle: 0 });
        expect(allFinite(car.group)).toBe(true);
        car.dispose();
      }
    for (const livery of spec.liveries) {
      const car = createCarModel(spec, 'electric', { livery: livery.id, custom: { base: '#000000', accent: '#ffffff', trim: '#ff0000' }, number: 0 }, defaultSetup(spec), 'low');
      car.dispose();
    }
  }
});

it.each(cases)('wears a light kit outside its shell, $name', ({ spec, power }) => {
  const setup = defaultSetup(spec);
  const car = createCarModel(spec, power, { livery: spec.liveries[0]?.id ?? '', custom: null, number: 42, lights: true }, setup, 'low');
  const lamps = car.group.children.flatMap((o) => (o instanceof THREE.Mesh && o.material instanceof THREE.MeshBasicMaterial ? [o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>] : []));
  expect(lamps).toHaveLength(2);
  expect(allFinite(car.group)).toBe(true);
  const [front, rear] = lamps.map((l) => new THREE.Box3().setFromBufferAttribute(l.geometry.getAttribute('position') as THREE.BufferAttribute));
  if (!front || !rear) throw new Error('no lamps');
  expect(front.min.z).toBeGreaterThan(0);
  expect(rear.max.z).toBeLessThan(0);
  const d = carDims(spec, power, setup);
  for (const box of [front, rear]) {
    expect(box.max.x).toBeCloseTo(-box.min.x, 5);
    expect(box.max.x).toBeLessThan(d.halfWidth + 0.01);
    expect(box.min.y).toBeGreaterThan(d.floor - 0.01);
  }
  // No light by day costs nothing, and at night there is one lamp.
  const spots = (): number => car.group.children.filter((o) => o instanceof THREE.SpotLight).length;
  car.shine(0);
  expect(spots()).toBe(0);
  car.shine(5);
  car.shine(6);
  expect(spots()).toBe(1);
  car.dispose();
});

it.each(cases)('has its wheels dyed near and far, $name', ({ spec, power }) => {
  const dyed = (rims: RimDye | null): Set<string> => {
    const car = createCarModel(spec, power, { livery: spec.liveries[0]?.id ?? '', custom: null, number: 7, rims }, defaultSetup(spec), 'low');
    const seen = new Set<string>();
    car.group.traverse((o) => {
      if (!(o instanceof THREE.InstancedMesh)) return;
      const color = (o.geometry as THREE.BufferGeometry).getAttribute('color');
      if (!color) return;
      for (let i = 0; i < color.count; i++) seen.add(`${o.id - car.group.id}:${new THREE.Color().fromBufferAttribute(color as THREE.BufferAttribute, i).getHexString()}`);
    });
    car.dispose();
    return seen;
  };
  const green = new THREE.Color(RIMS.find((r) => r.id === 'green')?.color).getHexString();
  const count = (set: Set<string>): number => [...set].filter((c) => c.endsWith(green)).length;
  expect(count(dyed(null))).toBe(0);
  expect(count(dyed('green'))).toBe(2);
});
