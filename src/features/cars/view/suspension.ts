import * as THREE from 'three';
import { castInstanced } from '@/shared/render';
import { at, Mesher } from './geometry';
import type { Axle, Dims } from './dims';
import type { LinkageMaterials } from './materials';
import type { Profile } from './shell';
import { hubGeometry, nutGeometry, rimGeometry, rimLook, tyreGeometry } from './wheels';
import type { TireId } from '@/features/surfaces';

/** Where the linkage of one axle meets the chassis. All x values are for the car's left side. */
export interface AxleAnchors {
  readonly axle: Axle;
  /** Half distance between the lower hinge pins. */
  readonly inner: number;
  /** Half spread of a lower A-arm along the car. */
  readonly spread: number;
  readonly towerX: number;
  readonly towerY: number;
  readonly towerZ: number;
  readonly shockZ: number;
  /** Distance from the wheel centre inwards to the outer pivots. */
  readonly pivot: number;
  /** Share of the shock, from its top, that is under the bodywork of the standing car. The spring starts below it, or it would show through the paint. */
  readonly covered: number;
}

/** The tower reaches this far beyond the shocks, and its top stays this far under the paint. */
const TOWER_EDGE = 0.006;
const UNDER = 0.009;

/** Where a shock stands on its lower arm, as a share of the way out. */
const FOOT = 0.74;
const springRadius = (d: Dims): number => 0.0078 * (d.front.radius / 0.045);

/** Foot of the shock on the arm of a wheel whose centre is at `x`, `y`, for the car's left side. */
const footOf = (d: Dims, a: Omit<AxleAnchors, 'covered'>, x: number, y: number): readonly [number, number] => {
  const low = y - a.axle.radius * 0.34;
  const hinge = d.deck + 0.001;
  return [a.inner + (x - a.pivot - a.inner) * FOOT, hinge + (low - hinge) * FOOT + 0.004];
};

/** How far down the coil would cut through the paint. A shock that stands free under a wing does not. */
const coveredShare = (d: Dims, profile: Profile, a: Omit<AxleAnchors, 'covered'>): number => {
  const [footX, footY] = footOf(d, a, a.axle.half, a.axle.rest);
  const coil = springRadius(d) * 1.2;
  for (let t = 1; t >= 0; t -= 0.02) {
    const x = a.towerX + (footX - a.towerX) * t;
    const y = a.towerY + (footY - a.towerY) * t;
    const inside = profile.topAt(a.shockZ, x - coil) > y;
    if (inside && profile.topAt(a.shockZ, x + coil) < y + coil * 0.4) return Math.min(0.75, t);
  }
  return 0;
};

export const anchorsOf = (d: Dims, profile: Profile): readonly [AxleAnchors, AxleAnchors] => {
  const one = (axle: Axle): AxleAnchors => {
    const k = axle.radius / 0.045;
    const inner = 0.019 * k;
    const pivot = axle.width / 2 + 0.008;
    let towerX = Math.min(inner * 2.2, axle.half - pivot - 0.006);
    const shockZ = axle.z - (axle.front ? 0.011 : 0.013);
    // A formula car keeps everything as low as its nose.
    const formula = d.style === 'formula';
    const open = formula || d.style === 'buggy2' || d.style === 'buggy4';
    let towerY = axle.rest + (formula ? 0.025 : Math.max(0.046, d.travel * 1.1));
    // Under a full body the towers must stay below the paint.
    if (!open) {
      // But never so low that the shock has no stroke left.
      const lowest = axle.rest + Math.min(0.044, d.travel * 0.9 + 0.012);
      const roofAt = (x: number): number => Math.min(profile.topAt(shockZ, x), profile.topAt(shockZ, x + TOWER_EDGE));
      // Where the bonnet falls away to its sides they stand closer together, and where it is low all over they are shorter.
      let x = towerX;
      while (x > inner * 1.1 && roofAt(x) < lowest + UNDER) x -= 0.001;
      if (roofAt(x) >= lowest + UNDER) towerX = x;
      towerY = Math.min(towerY, Math.max(axle.rest + 0.03, roofAt(towerX) - UNDER));
    }
    const a = { axle, inner, spread: 0.45 * axle.radius, towerX, towerY, towerZ: shockZ - 0.004, shockZ, pivot };
    // The body of an open car stands between its shocks and never over them.
    return { ...a, covered: open ? 0 : coveredShare(d, profile, a) };
  };
  return [one(d.front), one(d.rear)];
};

export interface Linkage {
  /** Everything that moves with the wheels. */
  readonly meshes: readonly THREE.InstancedMesh[];
  readonly tyres: THREE.InstancedMesh;
  /** Puts another set of tyres on the rims. */
  fit(tire: TireId): void;
  /** Places wheel `i` (front left, front right, rear left, rear right) and all that hangs on it. */
  setWheel(i: number, x: number, y: number, z: number, steer: number, angle: number, bend?: number): void;
  /** Call after the wheels of a frame are set. */
  commit(): void;
}

const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
/** How far the wheel on a bent arm leans outwards at the top, rad. */
const BENT_LEAN = 0.3;
const DOWN = new THREE.Vector3(0, -1, 0);
const X = new THREE.Vector3(1, 0, 0);

const instanced = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number): THREE.InstancedMesh => {
  const mesh = castInstanced(new THREE.InstancedMesh(geometry, material, count));
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  // The parts never leave the car, so one fixed sphere serves culling.
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.45);
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, hidden);
  return mesh;
};

const solidRod = (color: string): THREE.BufferGeometry => new Mesher().add(new THREE.CylinderGeometry(1, 1, 1, 7, 1), color).build();

/** A coil spring of unit length hanging from the origin, with the cup it stands in. */
const springGeometry = (radius: number, wire: number, color: string, fine: boolean): THREE.BufferGeometry => {
  const turns = 6;
  const steps = turns * (fine ? 14 : 7);
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2;
    points.push(new THREE.Vector3(Math.cos(a) * radius, -t, Math.sin(a) * radius));
  }
  const m = new Mesher();
  m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), steps, wire, fine ? 6 : 3, false), color);
  return m.add(new THREE.CylinderGeometry(radius * 1.2, radius * 0.7, 0.07, fine ? 14 : 8), '#24282d', at(0, -1.02, 0)).build();
};

const shockBodyGeometry = (radius: number, color: string): THREE.BufferGeometry => {
  const m = new Mesher();
  m.add(new THREE.CylinderGeometry(radius, radius, 1, 10), color, at(0, -0.5, 0));
  m.add(new THREE.CylinderGeometry(radius * 1.35, radius * 1.35, 0.14, 10), '#c9cdd1', at(0, -0.07, 0));
  m.add(new THREE.CylinderGeometry(radius * 1.25, radius * 1.25, 0.1, 10), '#c9cdd1', at(0, -0.95, 0));
  return m.build();
};

export interface LinkageLook {
  readonly tire: TireId;
  readonly rim: string;
  /** Anodised parts. */
  readonly anodised: string;
  readonly spring: string;
}

export const createLinkage = (
  d: Dims,
  anchors: readonly [AxleAnchors, AxleAnchors],
  materials: LinkageMaterials,
  look: LinkageLook,
  fine: boolean,
): Linkage => {
  const f = d.front;
  const rim = { ...rimLook(d.style, f.radius), color: look.rim };
  const tyres = instanced(tyreGeometry(look.tire, f.radius, f.width, rim.radius, fine), materials.rubber, 4);
  const fit = (tire: TireId): void => {
    tyres.geometry.dispose();
    tyres.geometry = tyreGeometry(tire, f.radius, f.width, rim.radius, fine);
  };
  const rims = instanced(rimGeometry(rim, f.width, fine), materials.plastic, 4);
  const nuts = instanced(nutGeometry(rim, f.width, look.anodised), materials.metal, 4);
  const hubs = instanced(hubGeometry(f.radius, f.width), materials.plastic, 4);
  const arms = instanced(solidRod('#1b1e22'), materials.plastic, 14);
  const rods = instanced(solidRod('#b9bec4'), materials.metal, 16);
  const scale = f.radius / 0.045;
  const springs = instanced(springGeometry(springRadius(d), 0.0015 * scale, look.spring, fine), materials.metal, 4);
  const bodies = instanced(shockBodyGeometry(0.0052 * scale, look.anodised), materials.metal, 4);
  const meshes = [tyres, rims, nuts, hubs, arms, rods, springs, bodies];

  const position = new THREE.Vector3();
  const size = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const steering = new THREE.Quaternion();
  const leaning = new THREE.Quaternion();
  const spinning = new THREE.Quaternion();
  const turned = new THREE.Quaternion();
  const rotation = new THREE.Quaternion();
  const matrix = new THREE.Matrix4();
  const about = new THREE.Quaternion().setFromAxisAngle(Y, Math.PI);
  const none = new THREE.Quaternion();

  const link = (mesh: THREE.InstancedMesh, i: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, radius: number): void => {
    direction.set(bx - ax, by - ay, bz - az);
    const length = direction.length() || 1e-6;
    rotation.setFromUnitVectors(Y, direction.divideScalar(length));
    position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    size.set(radius, length, radius);
    mesh.setMatrixAt(i, matrix.compose(position, rotation, size));
  };

  const setWheel = (i: number, x: number, y: number, z: number, steer: number, angle: number, bend = 0): void => {
    const a = anchors[i < 2 ? 0 : 1];
    const axle = a.axle;
    const side = i % 2 === 0 ? 1 : -1;
    const k = axle.radius / f.radius;
    const wk = axle.width / f.width;
    const r = axle.radius;
    steering.setFromAxisAngle(Y, steer);
    if (bend > 0) steering.multiply(leaning.setFromAxisAngle(Z, -side * bend * BENT_LEAN));
    spinning.setFromAxisAngle(X, angle);
    turned.copy(side > 0 ? none : about);
    position.set(x, y, z);
    size.set(wk, k, k);
    rotation.copy(steering).multiply(spinning).multiply(turned);
    matrix.compose(position, rotation, size);
    tyres.setMatrixAt(i, matrix);
    rims.setMatrixAt(i, matrix);
    nuts.setMatrixAt(i, matrix);
    rotation.copy(steering).multiply(turned);
    hubs.setMatrixAt(i, matrix.compose(position, rotation, size));

    const inX = side * a.inner;
    const outX = x - side * a.pivot;
    const low = y - r * 0.34;
    const high = y + r * 0.36;
    const thick = 0.0028 * k * (f.radius / 0.045);
    // Lower A-arm.
    link(arms, i * 2, inX, d.deck + 0.001, axle.z + a.spread, outX, low, z + 0.004, thick);
    link(arms, i * 2 + 1, inX, d.deck + 0.001, axle.z - a.spread, outX, low, z - 0.004, thick);
    // Upper turnbuckle.
    link(rods, i, side * a.inner * 1.3, Math.max(d.deck + 0.012, axle.rest + r * 0.34), axle.z + 0.002, outX, high, z, thick * 0.55);
    // Driveshaft.
    if (!axle.front || d.frontDriven) link(rods, 4 + i, side * a.inner * 0.7, axle.rest, axle.z, x - side * (axle.width / 2 + 0.002), y, z, thick * 0.75);
    // Steering arm and tie rod in front, toe link behind.
    const ox = -side * (axle.width / 2 + 0.006);
    const oz = axle.front ? -r * 0.6 : r * 0.55;
    const cos = Math.cos(steer);
    const sin = Math.sin(steer);
    const tx = x + ox * cos + oz * sin;
    const tz = z - ox * sin + oz * cos;
    if (axle.front) link(arms, 8 + i, outX, y, z, tx, y, tz, thick * 0.75);
    link(rods, 8 + i, side * a.inner * 0.55, d.deck + 0.012, axle.z + (axle.front ? -r * 0.66 : r * 0.62), tx, y, tz, thick * 0.45);

    // Coil-over from the tower down to the lower arm.
    const sx = side * a.towerX;
    const [footX, by] = footOf(d, a, side * x, y);
    const bx = side * footX;
    const bz = a.shockZ + 0.004;
    const [restX, restY] = footOf(d, a, axle.half, axle.rest);
    const restLength = Math.hypot(restX - a.towerX, restY - a.towerY, 0.004);
    direction.set(bx - sx, by - a.towerY, bz - a.shockZ);
    const length = direction.length() || 1e-6;
    direction.divideScalar(length);
    rotation.setFromUnitVectors(DOWN, direction);
    position.set(sx, a.towerY, a.shockZ);
    const body = restLength * 0.5;
    size.set(1, body, 1);
    bodies.setMatrixAt(i, matrix.compose(position, rotation, size));
    const start = length * a.covered;
    position.addScaledVector(direction, start);
    size.set(1, length * 0.9 - start, 1);
    springs.setMatrixAt(i, matrix.compose(position, rotation, size));
    const from = body * 0.9;
    link(rods, 12 + i, sx + direction.x * from, a.towerY + direction.y * from, a.shockZ + direction.z * from, bx, by, bz, thick * 0.45);
    // The lug on the arm that holds its foot.
    link(arms, 10 + i, bx, by + 0.0035 * k, bz, bx, by - 0.0055 * k, bz, thick * 1.5);
  };

  return {
    meshes,
    tyres,
    fit,
    setWheel,
    commit: () => {
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    },
  };
};
