import * as THREE from 'three';
import { BRANDS, clamp } from '@/shared';
import type { Quality } from '@/shared/render';
import { castInstanced, disposeTree } from '@/shared/render';
import type { PowerType } from '@/features/powertrain';
import type { Pose, Vehicle } from '@/features/vehicle-dynamics';
import { liveryOf, paintOf, RIMS } from '../paint';
import type { TireId } from '@/features/surfaces';
import type { CarLook, CarSetup, CarSpec } from '../types';
import { SWATCH } from './atlas';
import { buildChassis } from './chassis';
import { carDims } from './dims';
import type { V3 } from './geometry';
import { at, Mesher, tube } from './geometry';
import { createCarLights } from './lights';
import { paintLivery } from './livery';
import { createCarMaterials, createDirtUniforms, createTankMaterial, withDirt } from './materials';
import { buildPower } from './power';
import { dressRally } from './rally';
import type { BodyShape } from './shapes';
import { bodyShape } from './shapes';
import { createScuffs } from '../scuffs';
import type { Detail, Hole, Profile } from './shell';
import { boundsOf, finGeometry, loftPods, loftShell, painted, profileOf, wingGeometries } from './shell';
import { anchorsOf, createLinkage } from './suspension';
import { farWheelGeometry, rimLook } from './wheels';

export interface CarModel {
  /** Origin at the centre of gravity, body axes: +z forward, +y up, +x left. */
  readonly group: THREE.Group;
  /** Moves the group to the pose and animates wheels, arms, shocks, steering and antenna. */
  update(vehicle: Vehicle, pose: Pose, dt: number): void;
  /** Standing pose for the garage. `spin` turns the wheels, `steer` is -1..1. */
  idle(dt: number, steer: number, spin?: number): void;
  /** Puts these tyres on, if others are. */
  fit(tire: TireId): void;
  /** 0 = clean, 1 = caked. `color` is the linear RGB of the dirt. */
  setDirt(amount: number, color: readonly [number, number, number]): void;
  /** Wears the shell where it is nearest to this point in car space, by 0..1. */
  scrape(x: number, y: number, z: number, amount: number): void;
  /** Whether the aerial is drawn: a camera on the roof does without. */
  showAerial(on: boolean): void;
  /** Lights the ground ahead of a car that wears the light kit. Call it before the shaders are compiled. */
  shine(strength: number): void;
  /** Exhaust outlet in group space, null on electric cars. */
  readonly exhaust: THREE.Vector3 | null;
  dispose(): void;
}

const DETAIL: Record<Quality, Detail> = {
  low: { step: 0.013, samples: 2 },
  medium: { step: 0.009, samples: 3 },
  high: { step: 0.0065, samples: 3 },
};

/** Apparent distance at which the simple model takes over, measured with the chase camera's lens. */
const FAR = 7;
const CHASE_LENS = Math.tan((29 * Math.PI) / 180);

/** Level of detail by apparent size, so a long lens from the drivers' stand still gets the full car. */
class CarLod extends THREE.LOD {
  private readonly eye = new THREE.Vector3();
  private readonly centre = new THREE.Vector3();

  override update(camera: THREE.Camera): void {
    const near = this.levels[0]?.object;
    const far = this.levels[1]?.object;
    if (!near || !far) return;
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    this.centre.setFromMatrixPosition(this.matrixWorld);
    let distance = this.eye.distanceTo(this.centre);
    if (camera instanceof THREE.PerspectiveCamera) distance *= Math.tan((camera.getEffectiveFOV() * Math.PI) / 360) / CHASE_LENS;
    // A little hysteresis stops flicker on the boundary.
    const simple = distance > (far.visible ? FAR - 0.4 : FAR + 0.4);
    near.visible = !simple;
    far.visible = simple;
  }
}

/** The aerial in its tube: whips about under acceleration. */
const createAntenna = (base: V3, height: number, material: THREE.Material) => {
  const m = new Mesher();
  const shaft = new THREE.CylinderGeometry(0.0016, 0.002, height, 5, 12, true);
  shaft.translate(0, height / 2, 0);
  m.add(shaft, '#eceae2');
  m.add(new THREE.CylinderGeometry(0.0034, 0.0034, 0.011, 6), '#e4301f', at(0, height, 0));
  m.add(new THREE.CylinderGeometry(0.0042, 0.0048, 0.014, 6), '#15171a', at(0, 0.007, 0));
  const geometry = m.build();
  const attribute = geometry.getAttribute('position') as THREE.BufferAttribute;
  const rest = Float32Array.from(attribute.array);
  attribute.setUsage(THREE.DynamicDrawUsage);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, height / 2, 0), height);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...base);
  mesh.castShadow = true;
  let bendX = 0;
  let bendZ = 0;
  let speedX = 0;
  let speedZ = 0;
  return {
    mesh,
    /** `ax` and `az` are the car's accelerations to its left and forward. */
    sway: (dt: number, ax: number, az: number): void => {
      if (dt <= 0) return;
      const wantX = clamp(-ax * 0.0012, -0.045, 0.045);
      const wantZ = clamp(-az * 0.0012, -0.045, 0.045);
      const steps = Math.ceil(dt * 120);
      const h = dt / steps;
      for (let i = 0; i < steps; i++) {
        speedX += ((wantX - bendX) * 260 - speedX * 6.5) * h;
        speedZ += ((wantZ - bendZ) * 260 - speedZ * 6.5) * h;
        bendX = clamp(bendX + speedX * h, -0.07, 0.07);
        bendZ = clamp(bendZ + speedZ * h, -0.07, 0.07);
      }
      const drop = (bendX * bendX + bendZ * bendZ) / (2 * height);
      for (let i = 0; i < attribute.count; i++) {
        const y = rest[i * 3 + 1] as number;
        const t = clamp(y / height, 0, 1);
        const k = t * t;
        attribute.setXYZ(i, (rest[i * 3] as number) + bendX * k, y - drop * k, (rest[i * 3 + 2] as number) + bendZ * k);
      }
      attribute.needsUpdate = true;
    },
  };
};

/** A black gasket round each opening hides the cut edge. */
const trimHoles = (m: Mesher, profile: Profile, holes: readonly Hole[]): void => {
  const edge = (from: readonly [number, number], to: readonly [number, number]): void => {
    const points: V3[] = [];
    for (let i = 0; i <= 6; i++) {
      const x = from[0] + ((to[0] - from[0]) * i) / 6;
      const z = from[1] + ((to[1] - from[1]) * i) / 6;
      const y = profile.topAt(z, x);
      if (y > -Infinity) points.push([x, y + 0.0004, z]);
    }
    if (points.length > 1) tube(m, '#16181b', points, 0.0014, points.length * 2, 4);
  };
  for (const h of holes) {
    edge([h.x0, h.z0], [h.x1, h.z0]);
    edge([h.x0, h.z1], [h.x1, h.z1]);
    edge([h.x0, h.z0], [h.x0, h.z1]);
    edge([h.x1, h.z0], [h.x1, h.z1]);
  }
};

/** Helmet, visor and shoulders in an open cockpit. */
const seatDriver = (m: Mesher, { y, z, radius: r }: NonNullable<BodyShape['driver']>, shell: string, stripe: string): void => {
  m.add(new THREE.SphereGeometry(r * 1.15, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#22262b', at(0, y - r * 1.5, z - r * 0.2));
  m.add(new THREE.SphereGeometry(r, 16, 12), shell, at(0, y, z));
  // The visor looks forward, a band of the club's colour runs over the top.
  m.add(new THREE.SphereGeometry(r * 1.03, 14, 5, Math.PI * 0.14, Math.PI * 0.72, Math.PI * 0.36, Math.PI * 0.2), '#0f1316', at(0, y, z));
  m.add(new THREE.TorusGeometry(r * 0.985, r * 0.13, 5, 20, Math.PI), stripe, at(0, y, z, 0, Math.PI / 2));
};

const shadowed = (mesh: THREE.Mesh): THREE.Mesh => {
  mesh.castShadow = true;
  return mesh;
};

export const createCarModel = (spec: CarSpec, power: PowerType, look: CarLook, setup: CarSetup, quality: Quality): CarModel => {
  const d = carDims(spec, power, setup);
  const shape = bodyShape(d);
  const profile = profileOf(shape, d);
  const bounds = boundsOf(profile);
  const livery = liveryOf(spec, look);
  const colors = paintOf(spec, look);
  const detail = DETAIL[quality];

  const plastic = new Mesher();
  const metal = new Mesher();
  const unit = buildPower(
    { plastic, metal },
    d,
    profile,
    { anodised: colors.accent, accent: colors.accent, trim: colors.trim, cells: spec.electric.spec.cells },
    shape.greenhouse.back - 0.002,
  );
  const anchors = anchorsOf(d, profile);
  buildChassis({ plastic, metal }, d, shape, profile, anchors, colors.accent);
  trimHoles(plastic, profile, unit.holes);
  if (shape.driver) seatDriver(plastic, shape.driver, colors.trim, colors.accent);

  if (d.style === 'rally') dressRally(plastic, d, profile, colors.accent);

  const lights = look.lights ? createCarLights(plastic, d, shape, profile) : null;

  // A buggy loses the pod on the side where the engine's pipe or the battery sits.
  const podSides = d.style === 'formula' ? [1, -1] : d.power === 'nitro' ? [1] : [-1];
  const wings = (): THREE.BufferGeometry[] => [...(shape.wing ? wingGeometries(shape.wing) : []), ...(shape.frontWing ? wingGeometries(shape.frontWing, false) : [])];
  const body = new Mesher();
  body.add(loftShell(profile, d, shape, bounds, unit.holes, detail));
  const pods = loftPods(d, shape, bounds, podSides, unit.holes);
  if (pods) body.add(pods);
  if (shape.fin) body.add(finGeometry(profile, shape));
  for (const part of wings()) body.add(part);

  const texture = paintLivery(
    profile,
    shape,
    d,
    bounds,
    { base: colors.base, accent: colors.accent, trim: colors.trim, pattern: look.mask ?? livery.pattern, number: look.number, power, sponsor: BRANDS.find((b) => b.id === look.sponsor) ?? null },
    unit.holes,
    quality === 'low' ? 512 : 1024,
  );

  const dirt = createDirtUniforms(d.deck - 0.01, d.deck + 0.085, new THREE.Vector4(d.front.z, d.rear.z, d.front.radius, d.front.half));
  const { patches, wear } = createScuffs();
  const materials = createCarMaterials(texture, dirt, { value: patches });
  const rimColor = RIMS.find((r) => r.id === look.rims)?.color ?? rimLook(d.style, d.front.radius).color;
  const linkage = createLinkage(
    d,
    anchors,
    materials.linkage,
    { tire: setup.tire, rim: rimColor, anodised: colors.accent, spring: d.power === 'nitro' ? '#c8281e' : '#1f6fd0' },
    quality !== 'low',
  );

  const near = new THREE.Group();
  const paintMesh = shadowed(new THREE.Mesh(body.build(), materials.paint));
  near.add(paintMesh, shadowed(new THREE.Mesh(plastic.build(), materials.plastic)), shadowed(new THREE.Mesh(metal.build(), materials.metal)));
  near.add(...linkage.meshes);
  const spinner = new THREE.Mesh(unit.spinner.geometry, materials.bare);
  spinner.position.set(...unit.spinner.position);
  near.add(spinner);
  if (unit.tank) near.add(new THREE.Mesh(unit.tank, createTankMaterial()));

  // The aerial leaves through the shell just behind the roof.
  const aerialZ = shape.greenhouse.roofRear - 0.014;
  const roof = profile.topAt(aerialZ, 0.022);
  const aerialFoot = d.deck + 0.012;
  const antenna = createAntenna([0.022, aerialFoot, aerialZ], (roof > -Infinity ? roof : d.deck + 0.06) - aerialFoot + 0.095, materials.plastic);
  near.add(antenna.mesh);

  // Far away: the same paint on a coarse shell, four drums and a plate.
  const farBody = new Mesher();
  farBody.add(loftShell(profile, d, shape, bounds, [], { step: 0.035, samples: 1 }));
  const farPods = loftPods(d, shape, bounds, podSides, []);
  if (farPods) farBody.add(farPods);
  for (const part of wings()) farBody.add(part);
  if (shape.fin) farBody.add(painted(new THREE.BoxGeometry(0.002, 0.02, 0.06).translate(0, profile.topAt(shape.greenhouse.back, 0), shape.greenhouse.back), SWATCH.accent));
  const farParts = new Mesher();
  farParts.add(new THREE.BoxGeometry(Math.min(d.halfWidth * 1.1, (d.rear.half - d.rear.width / 2) * 1.7), 0.014, d.front.z - d.rear.z + d.front.radius), '#22252a', at(0, d.deck, (d.front.z + d.rear.z) / 2));
  const far = new THREE.Group();
  const farWheels = new THREE.InstancedMesh(farWheelGeometry(d.front.radius, d.front.width, rimColor), withDirt(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), dirt, 0.3), 4);
  // Same wheels, same places.
  farWheels.instanceMatrix = linkage.tyres.instanceMatrix;
  farWheels.boundingSphere = linkage.tyres.boundingSphere;
  castInstanced(farWheels);
  far.add(shadowed(new THREE.Mesh(farBody.build(), materials.paint)), shadowed(new THREE.Mesh(farParts.build(), materials.plastic)), farWheels);
  far.visible = false;

  const lod = new CarLod();
  lod.addLevel(near, 0);
  lod.addLevel(far, FAR);
  const group = new THREE.Group();
  group.name = `${spec.id} ${power}`;
  group.add(lod);
  // Seen from afar as well: at night they are all there is of a car.
  if (lights) group.add(...lights.meshes);

  const lastVelocity = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const acceleration = new THREE.Vector3();
  const inverse = new THREE.Quaternion();
  let fitted = setup.tire;
  let moving = false;
  let idleAngle = 0;
  let spin = 0;
  const axis = unit.spinner.axis;

  const turnSpinner = (dt: number, rate: number): void => {
    spin = (spin + rate * dt) % (Math.PI * 2);
    spinner.rotation[axis] = spin;
  };

  const idle = (dt: number, steer: number, wheelSpin = 0): void => {
    idleAngle = (idleAngle + wheelSpin * dt) % (Math.PI * 2);
    const angle = -clamp(steer, -1, 1) * d.maxSteer;
    for (let i = 0; i < 4; i++) {
      const axle = i < 2 ? d.front : d.rear;
      linkage.setWheel(i, i % 2 === 0 ? axle.half : -axle.half, axle.rest, axle.z, i < 2 ? angle : 0, idleAngle);
    }
    linkage.commit();
    antenna.sway(dt, 0, 0);
    moving = false;
  };
  idle(0, 0);

  return {
    group,
    exhaust: unit.exhaust,
    update: (vehicle, pose, dt) => {
      const { position, rotation } = pose;
      group.position.set(position.x, position.y, position.z);
      group.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
      for (let i = 0; i < 4; i++) {
        const w = vehicle.wheels[i as 0 | 1 | 2 | 3];
        linkage.setWheel(i, w.mount.x, w.mount.y + w.compression, w.mount.z, w.steer, w.angle, w.bend);
      }
      linkage.commit();
      if (dt <= 0) return;
      velocity.set(vehicle.velocity.x, vehicle.velocity.y, vehicle.velocity.z);
      if (moving) acceleration.subVectors(velocity, lastVelocity).divideScalar(dt);
      else acceleration.set(0, 0, 0);
      moving = true;
      lastVelocity.copy(velocity);
      acceleration.applyQuaternion(inverse.copy(group.quaternion).invert());
      antenna.sway(dt, acceleration.x, acceleration.z);
      const state = vehicle.powertrain.state;
      lights?.brake(vehicle.input.brake > 0.1);
      turnSpinner(dt, d.power === 'nitro' ? state.rpm * 0.0016 : 14 + state.load * 30);
    },
    idle,
    fit: (tire) => {
      if (tire === fitted) return;
      fitted = tire;
      linkage.fit(tire);
    },
    shine: (strength) => lights?.shine(strength, group),
    showAerial: (on) => {
      antenna.mesh.visible = on;
    },
    scrape: (x, y, z, amount) => {
      if (amount <= 0) return;
      // The physics knows a car as a box; what gets scraped is the nearest bit of shell or wing in it.
      const skin = paintMesh.geometry.getAttribute('position').array;
      let nearest = 0;
      let least = Infinity;
      for (let i = 0; i < skin.length; i += 3) {
        const gap = ((skin[i] as number) - x) ** 2 + ((skin[i + 1] as number) - y) ** 2 + ((skin[i + 2] as number) - z) ** 2;
        if (gap >= least) continue;
        least = gap;
        nearest = i;
      }
      wear(skin[nearest] as number, skin[nearest + 1] as number, skin[nearest + 2] as number, amount);
    },
    setDirt: (amount, color) => {
      dirt.uDirt.value = clamp(amount, 0, 1);
      dirt.uDirtColor.value.setRGB(color[0], color[1], color[2]);
    },
    dispose: () => disposeTree(group),
  };
};
