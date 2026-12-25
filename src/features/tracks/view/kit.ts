import * as THREE from 'three';
import type { Rng } from '@/shared';
import { clamp, createRng } from '@/shared';
import type { Quality } from '@/shared/render';
import { canvasTexture } from '@/shared/render';
import { createClearance } from '../clearance';
import { createSight } from '../sight';
import type { Hides } from '../sight';
import type { LinePoint, Projection, TimeOfDay, Track } from '../types';

export const linePoint = (): LinePoint => ({ x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 });
export const projection = (): Projection => ({ s: 0, offset: 0, distance: 0 });

/** A point beside the centre line with the direction of travel there. */
export interface Spot {
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  yaw: number;
}

/** What every part of the scenery needs to know about the place it is building. */
export interface Site {
  readonly track: Track;
  readonly time: TimeOfDay;
  readonly quality: Quality;
  readonly rng: Rng;
  /** Spacing of the rendered ground lattice in grid cells. */
  readonly step: number;
  /** Ground height exactly as the ground mesh draws it, so painted lines never sink into it. */
  height(x: number, z: number): number;
  /** Metres of free ground between a point and the edging or pit lane. Negative on the track. */
  clearance(x: number, z: number): number;
  /** Metres of track that something hides from the drivers' stand. */
  readonly hides: Hides;
  /** The point `offset` metres left of the centre line at distance `s`. */
  beside(s: number, offset: number): Spot;
  /** Extent of the height grid. */
  readonly bounds: { readonly x0: number; readonly z0: number; readonly x1: number; readonly z1: number };
  /** Extent of the centre line alone. */
  readonly core: { readonly x0: number; readonly z0: number; readonly x1: number; readonly z1: number };
}

export const createSite = (track: Track, time: TimeOfDay, quality: Quality): Site => {
  const g = track.ground;
  // Boulders have edges: what is drawn has to be what the wheels meet.
  const step = track.course ? 1 : quality === 'high' ? 2 : quality === 'medium' ? 3 : 4;
  const lastC = Math.floor((g.cols - 1) / step);
  const lastR = Math.floor((g.rows - 1) / step);
  const size = step * g.cell;
  const h = (c: number, r: number): number => g.heights[r * step * g.cols + c * step] ?? 0;
  const height = (x: number, z: number): number => {
    const gx = clamp((x - g.originX) / size, 0, lastC - 0.001);
    const gz = clamp((z - g.originZ) / size, 0, lastR - 0.001);
    const c = Math.floor(gx);
    const r = Math.floor(gz);
    const u = gx - c;
    const v = gz - r;
    // Same diagonal as the triangles of the ground mesh.
    if (u + v <= 1) return h(c, r) * (1 - u - v) + h(c + 1, r) * u + h(c, r + 1) * v;
    return h(c + 1, r + 1) * (u + v - 1) + h(c + 1, r) * (1 - v) + h(c, r + 1) * (1 - u);
  };

  const at = linePoint();
  const beside = (s: number, offset: number): Spot => {
    track.center.at(s, at);
    const l = Math.hypot(at.tx, at.tz) || 1;
    const tx = at.tx / l;
    const tz = at.tz / l;
    const x = at.x + tz * offset;
    const z = at.z - tx * offset;
    return { x, y: height(x, z), z, tx, tz, yaw: Math.atan2(tx, tz) };
  };

  const length = track.center.length;

  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  const p = linePoint();
  for (let s = 0; s < length; s += 0.5) {
    track.center.at(s, p);
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    z0 = Math.min(z0, p.z);
    z1 = Math.max(z1, p.z);
  }
  return {
    track,
    time,
    quality,
    rng: createRng(track.def.seed * 977 + 5),
    step,
    height,
    clearance: createClearance(track.center, track.pit),
    hides: createSight(track),
    beside,
    bounds: { x0: g.originX, z0: g.originZ, x1: g.originX + (g.cols - 1) * g.cell, z1: g.originZ + (g.rows - 1) * g.cell },
    core: { x0, z0, x1, z1 },
  };
};

/** A road tyre lying flat: radius 1, height 1, with rounded shoulders, a groove round its tread and a hole in the middle. */
const tyreRing = (): THREE.BufferGeometry => {
  const profile = [[0.6, -0.34], [0.72, -0.47], [0.9, -0.42], [0.985, -0.24], [1, -0.06], [0.955, -0.03], [0.955, 0.03], [1, 0.06], [0.985, 0.24], [0.9, 0.42], [0.72, 0.47], [0.6, 0.34], [0.6, -0.34]] as const;
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 20);
};

/** A clay pot of height 1 on the ground, with a thick rim. */
const flowerPot = (): THREE.BufferGeometry =>
  new THREE.LatheGeometry([[0, 0], [0.36, 0], [0.38, 0.02], [0.5, 0.76], [0.55, 0.77], [0.56, 0.98], [0.545, 1], [0.49, 1], [0.48, 0.9]].map(([r, y]) => new THREE.Vector2(r, y)), 22);

/** Unit shapes, scaled and placed by the builders. None of them is ever uploaded itself. `fine` is for people seen from close by, `cold` puts them in winter clothes. */
export const createShapes = (fine = 1, cold = false) => ({
  cold,
  box: new THREE.BoxGeometry(1, 1, 1),
  tube: new THREE.CylinderGeometry(1, 1, 1, 8, 1, true),
  rod: new THREE.CylinderGeometry(1, 1, 1, 8 * fine),
  wheel: new THREE.CylinderGeometry(1, 1, 1, 12),
  taper: new THREE.CylinderGeometry(0.62, 1, 1, 8 * fine),
  dot: new THREE.CylinderGeometry(0.35, 1, 1, 9),
  cone: new THREE.ConeGeometry(1, 1, 8),
  pyramid: new THREE.ConeGeometry(1, 1, 4, 1, true),
  ball: new THREE.SphereGeometry(1, 9 * fine, 6 * fine),
  bead: new THREE.SphereGeometry(1, 6 * fine, 4 * fine),
  dome: new THREE.SphereGeometry(1, 9 * fine, 4 * fine, 0, Math.PI * 2, 0, Math.PI / 2),
  rock: new THREE.IcosahedronGeometry(1, 1),
  boulder: new THREE.IcosahedronGeometry(1, 2),
  tyre: tyreRing(),
  pot: flowerPot(),
});
export type Shapes = ReturnType<typeof createShapes>;
export const dropShapes = (shapes: Shapes): void => {
  for (const shape of Object.values(shapes)) if (typeof shape !== 'boolean') shape.dispose();
};

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Merges many coloured parts into one geometry, so a whole set of props costs one draw call. Parts
 * are placed inside a local frame set with `frame`.
 */
export class Builder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly uvs: number[] = [];
  private readonly indices: number[] = [];
  private readonly base = new THREE.Matrix4();
  private readonly matrix = new THREE.Matrix4();
  private readonly normalMatrix = new THREE.Matrix3();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly c = new THREE.Color();

  get empty(): boolean {
    return this.indices.length === 0;
  }

  /** Corners so far. */
  get count(): number {
    return this.positions.length / 3;
  }

  /** Moves the local frame: origin at x, y, z and local +z along `yaw`. */
  frame(x = 0, y = 0, z = 0, yaw = 0): this {
    this.base.makeRotationY(yaw).setPosition(x, y, z);
    return this;
  }

  private push(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, matrix: THREE.Matrix4): void {
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const uv = geometry.getAttribute('uv');
    const start = this.positions.length / 3;
    this.c.set(color);
    this.normalMatrix.getNormalMatrix(matrix);
    for (let i = 0; i < position.count; i++) {
      this.a.fromBufferAttribute(position, i).applyMatrix4(matrix);
      this.b.fromBufferAttribute(normal, i).applyMatrix3(this.normalMatrix).normalize();
      this.positions.push(this.a.x, this.a.y, this.a.z);
      this.normals.push(this.b.x, this.b.y, this.b.z);
      this.colors.push(this.c.r, this.c.g, this.c.b);
      this.uvs.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
    }
    const index = geometry.getIndex();
    if (index) for (let i = 0; i < index.count; i++) this.indices.push(start + index.getX(i));
    else for (let i = 0; i < position.count; i++) this.indices.push(start + i);
  }

  /** A shape at a local position with a scale and an optional rotation. */
  part(
    geometry: THREE.BufferGeometry,
    color: THREE.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): this {
    this.q.setFromEuler(this.e.set(rx, ry, rz, 'YXZ'));
    this.matrix.compose(this.a.set(x, y, z), this.q, this.b.set(sx, sy, sz));
    this.matrix.premultiply(this.base);
    this.push(geometry, color, this.matrix);
    return this;
  }

  /** A shape of unit height stretched from one local point to another, for limbs, legs and braces. */
  link(
    geometry: THREE.BufferGeometry,
    color: THREE.ColorRepresentation,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    radius: number,
    depth = radius,
  ): this {
    this.a.set(bx - ax, by - ay, bz - az);
    const length = this.a.length();
    if (length < 1e-6) return this;
    this.q.setFromUnitVectors(UP, this.a.divideScalar(length));
    this.matrix.compose(this.a.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), this.q, this.b.set(radius, length, depth));
    this.matrix.premultiply(this.base);
    this.push(geometry, color, this.matrix);
    return this;
  }

  /**
   * A smooth skin over rings along a path of local points, for bodies and limbs. A ring is x, y, z and its half width and
   * half depth. The ends stay open: close them with a small last ring. `sides` is how many faces go round.
   */
  loft(color: THREE.ColorRepresentation, sides: number, rings: readonly (readonly [number, number, number, number, number])[]): this {
    const start = this.positions.length / 3;
    const count = rings.length;
    this.c.set(color);
    const at = (i: number): THREE.Vector3 => {
      const r = rings[Math.max(0, Math.min(count - 1, i))] ?? [0, 0, 0, 0, 0];
      return new THREE.Vector3(r[0], r[1], r[2]);
    };
    // Every ring stands across the path. Its width starts out sideways and is carried along the bends.
    const wide = new THREE.Vector3(1, 0, 0);
    const skin: THREE.Vector3[] = [];
    const round: THREE.Vector3[] = [];
    rings.forEach(([, , , rx, rz], i) => {
      const along = at(i + 1).sub(at(i - 1)).normalize();
      wide.addScaledVector(along, -wide.dot(along));
      if (wide.lengthSq() < 0.05) wide.set(0, 0, 1).addScaledVector(along, -along.z);
      wide.normalize();
      const deep = new THREE.Vector3().crossVectors(wide, along);
      for (let j = 0; j <= sides; j++) {
        const angle = (j / sides) * Math.PI * 2;
        const c = Math.cos(angle);
        const n = Math.sin(angle);
        skin.push(at(i).addScaledVector(wide, rx * c).addScaledVector(deep, rz * n));
        round.push(new THREE.Vector3().addScaledVector(wide, -rx * n).addScaledVector(deep, rz * c));
      }
    });
    const row = sides + 1;
    for (let i = 0; i < count; i++)
      for (let j = 0; j < row; j++) {
        const v = i * row + j;
        const here = skin[v] as THREE.Vector3;
        const up = (skin[Math.min(count - 1, i + 1) * row + j] as THREE.Vector3).clone().sub(skin[Math.max(0, i - 1) * row + j] as THREE.Vector3);
        const normal = up.cross(round[v] as THREE.Vector3).transformDirection(this.base);
        const q = here.clone().applyMatrix4(this.base);
        this.positions.push(q.x, q.y, q.z);
        this.normals.push(normal.x, normal.y, normal.z);
        this.colors.push(this.c.r, this.c.g, this.c.b);
        this.uvs.push(j / sides, i / (count - 1));
        if (i === count - 1 || j === sides) continue;
        const k = start + v;
        this.indices.push(k, k + row, k + 1, k + 1, k + row, k + row + 1);
      }
    return this;
  }

  /** A triangle given by local points, lit on the side from which they run counter-clockwise. */
  triangle(color: THREE.ColorRepresentation, p: readonly number[]): this {
    const v = [0, 3, 6].map((i) => new THREE.Vector3(p[i], p[i + 1], p[i + 2]).applyMatrix4(this.base));
    const [a, b, c] = v as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    const start = this.positions.length / 3;
    this.c.set(color);
    for (const q of v) {
      this.positions.push(q.x, q.y, q.z);
      this.normals.push(n.x, n.y, n.z);
      this.colors.push(this.c.r, this.c.g, this.c.b);
      this.uvs.push(0, 0);
    }
    this.indices.push(start, start + 1, start + 2);
    return this;
  }

  /** Four local points counter-clockwise seen from the lit side. */
  quad(color: THREE.ColorRepresentation, p: readonly number[], uv?: readonly [number, number, number, number]): this {
    const start = this.positions.length / 3;
    const v = [0, 3, 6, 9].map((i) => new THREE.Vector3(p[i], p[i + 1], p[i + 2]).applyMatrix4(this.base));
    const [a, b, , d] = v as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
    const n = b.clone().sub(a).cross(d.clone().sub(a)).normalize();
    this.c.set(color);
    const [u0, v0, u1, v1] = uv ?? [0, 0, 1, 1];
    const corners = [u0, v0, u1, v0, u1, v1, u0, v1];
    v.forEach((q, i) => {
      this.positions.push(q.x, q.y, q.z);
      this.normals.push(n.x, n.y, n.z);
      this.colors.push(this.c.r, this.c.g, this.c.b);
      this.uvs.push(corners[i * 2] ?? 0, corners[i * 2 + 1] ?? 0);
    });
    this.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
    return this;
  }

  /** What was put together, as typed arrays. The builder lets go of its own numbers: a venue has millions of them. */
  geometry(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geo.setIndex(this.indices);
    geo.computeBoundingSphere();
    for (const list of [this.positions, this.normals, this.colors, this.uvs, this.indices]) list.length = 0;
    return geo;
  }
}

/** The merged meshes of all static props. */
export interface Sets {
  /** Cloth, wood, skin, rubber. */
  readonly matte: Builder;
  /** Painted plastic. */
  readonly gloss: Builder;
  readonly metal: Builder;
  /** Lamps and screens: colours above 1 bloom. */
  readonly glow: Builder;
  /** Large things that must not throw shadows: walls, roof, masts. */
  readonly shell: Builder;
  /** Pressed straw. */
  readonly straw: Builder;
  /** Paint on the ground. */
  readonly paint: Builder;
  /** Lettering from the sign atlas. */
  readonly signs: Builder;
  /** Lettering from the same atlas that shines by itself. */
  readonly screens: Builder;
  /** Lettering painted on the ground. */
  readonly stencils: Builder;
}

export const createSets = (): Sets => ({
  matte: new Builder(),
  gloss: new Builder(),
  metal: new Builder(),
  glow: new Builder(),
  shell: new Builder(),
  straw: new Builder(),
  paint: new Builder(),
  signs: new Builder(),
  screens: new Builder(),
  stencils: new Builder(),
});

/** Stalks lying this way and that, pale on dark, to be tinted. */
const strawTexture = (): THREE.CanvasTexture =>
  canvasTexture(256, 256, (g) => {
    const rng = createRng(57);
    g.fillStyle = '#5a5040';
    g.fillRect(0, 0, 256, 256);
    g.lineCap = 'butt';
    for (let i = 0; i < 1500; i++) {
      const x = rng.range(0, 256);
      const y = rng.range(0, 256);
      const turn = rng.range(-0.55, 0.55) + (rng.next() < 0.15 ? Math.PI / 2 : 0);
      const long = rng.range(8, 34);
      const light = 105 + 120 * (i / 1500) + rng.range(-30, 25);
      g.strokeStyle = `rgb(${Math.round(light)}, ${Math.round(light * 0.96)}, ${Math.round(light * 0.86)})`;
      g.lineWidth = rng.range(1.2, 3);
      g.beginPath();
      g.moveTo(x - Math.cos(turn) * long, y - Math.sin(turn) * long);
      g.lineTo(x + Math.cos(turn) * long, y + Math.sin(turn) * long);
      g.stroke();
    }
  });

/** Returns what fresh snow, 0..1, does to the paint on the ground. */
export const meshSets = (sets: Sets, atlas: THREE.Texture, root: THREE.Object3D, snowy = false): ((fresh: number) => void) => {
  const add = (builder: Builder, material: THREE.Material, cast: boolean, receive: boolean): void => {
    if (builder.empty) {
      material.dispose();
      return;
    }
    const mesh = new THREE.Mesh(builder.geometry(), material);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    root.add(mesh);
  };
  const standard = (p: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial =>
    new THREE.MeshStandardMaterial({ vertexColors: true, ...p });
  const offset = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  add(sets.matte, standard({ roughness: 0.86 }), true, true);
  add(sets.gloss, standard({ roughness: 0.34 }), true, true);
  add(sets.metal, standard({ roughness: 0.38, metalness: 0.82 }), true, true);
  add(sets.glow, new THREE.MeshBasicMaterial({ vertexColors: true }), false, false);
  add(sets.shell, standard({ roughness: 0.9 }), false, true);
  if (!sets.straw.empty) add(sets.straw, standard({ roughness: 0.95, map: strawTexture() }), true, true);
  const paint = standard({ roughness: 0.6, transparent: snowy, ...offset });
  const stencils = standard({ roughness: 0.6, map: atlas, alphaTest: 0.5, transparent: snowy, ...offset });
  add(sets.paint, paint, false, true);
  add(sets.signs, standard({ roughness: 0.7, map: atlas, alphaTest: 0.5 }), false, true);
  add(sets.screens, new THREE.MeshBasicMaterial({ vertexColors: true, map: atlas }), false, false);
  add(sets.stencils, stencils, false, true);
  return (fresh) => {
    if (!snowy) return;
    // Never all of it: the line that ends a lap has to be found.
    paint.opacity = stencils.opacity = 1 - 0.78 * fresh;
    stencils.alphaTest = 0.5 * stencils.opacity;
  };
};

/** Free ground for a prop of radius r: outside the edging, away from the drivers' stand and off the podium. */
export const freeSpot = (site: Site, x: number, z: number, r: number): boolean => {
  const { def, furniture } = site.track;
  if (furniture.some((f) => f.kind === 'podium' && Math.hypot(x - f.x, z - f.z) < f.room + r)) return false;
  return Math.hypot(x - def.stand.x, z - def.stand.z) > 4 + r && site.clearance(x, z) > r;
};
