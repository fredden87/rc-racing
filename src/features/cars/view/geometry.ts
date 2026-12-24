import * as THREE from 'three';

export type V3 = readonly [number, number, number];

const IDENTITY = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);
const WHITE = new THREE.Color(1, 1, 1);

/** A placement: position, XYZ Euler rotation and scale. */
export const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): THREE.Matrix4 =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  );

/** Collects many small parts that share one material into one indexed geometry, so they cost one draw call. */
export class Mesher {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly uv: number[] = [];
  private readonly color: number[] = [];
  private readonly index: number[] = [];

  get empty(): boolean {
    return this.index.length === 0;
  }

  get triangles(): number {
    return this.index.length / 3;
  }

  /** Appends a copy of `geometry`, moved by `matrix`. Vertex colours are multiplied by `tint`. */
  add(geometry: THREE.BufferGeometry, tint: THREE.ColorRepresentation = WHITE, matrix: THREE.Matrix4 = IDENTITY): this {
    const pos = geometry.getAttribute('position');
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
    const nrm = geometry.getAttribute('normal');
    const uv = geometry.getAttribute('uv');
    const col = geometry.getAttribute('color');
    const c = new THREE.Color(tint);
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix);
    const v = new THREE.Vector3();
    const base = this.position.length / 3;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(matrix);
      this.position.push(v.x, v.y, v.z);
      v.fromBufferAttribute(nrm, i).applyMatrix3(normalMatrix).normalize();
      this.normal.push(v.x, v.y, v.z);
      this.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
      this.color.push(c.r * (col ? col.getX(i) : 1), c.g * (col ? col.getY(i) : 1), c.b * (col ? col.getZ(i) : 1));
    }
    const count = geometry.index ? geometry.index.count : pos.count;
    const flip = matrix.determinant() < 0;
    for (let i = 0; i < count; i += 3) {
      const a = geometry.index ? geometry.index.getX(i) : i;
      const b = geometry.index ? geometry.index.getX(i + 1) : i + 1;
      const d = geometry.index ? geometry.index.getX(i + 2) : i + 2;
      this.index.push(base + a, base + (flip ? d : b), base + (flip ? b : d));
    }
    return this;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    return g;
  }
}

export const box = (m: Mesher, color: THREE.ColorRepresentation, size: V3, pos: V3, rx = 0, ry = 0, rz = 0): void => {
  m.add(new THREE.BoxGeometry(size[0], size[1], size[2]), color, at(pos[0], pos[1], pos[2], rx, ry, rz));
};

/** A cylinder between two points, optionally tapered towards `b`. */
export const rod = (m: Mesher, color: THREE.ColorRepresentation, a: V3, b: V3, radius: number, sides = 8, radiusB = radius): void => {
  const from = new THREE.Vector3(...a);
  const dir = new THREE.Vector3(...b).sub(from);
  const length = dir.length();
  if (length < 1e-6) return;
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().divideScalar(length));
  const matrix = new THREE.Matrix4().compose(from.addScaledVector(dir, 0.5), q, new THREE.Vector3(1, length, 1));
  m.add(new THREE.CylinderGeometry(radiusB, radius, 1, sides, 1), color, matrix);
};

/** A wire or pipe through the points. */
export const tube = (m: Mesher, color: THREE.ColorRepresentation, points: readonly V3[], radius: number, segments = 14, sides = 6): void => {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  m.add(new THREE.TubeGeometry(curve, segments, radius, sides, false), color);
};

const shapeOf = (outline: readonly (readonly [number, number])[]): THREE.Shape =>
  new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));

const extrude = (outline: readonly (readonly [number, number])[], depth: number): THREE.ExtrudeGeometry =>
  new THREE.ExtrudeGeometry(shapeOf(outline), { depth, bevelEnabled: false, curveSegments: 4 });

/** A flat plate lying in the ground plane: outline in [x, z], from `y` up by `thickness`. */
export const deckPlate = (m: Mesher, color: THREE.ColorRepresentation, outline: readonly (readonly [number, number])[], y: number, thickness: number): void => {
  m.add(extrude(outline.map(([x, z]) => [x, -z] as const), thickness), color, at(0, y, 0, -Math.PI / 2));
};

/** An upright plate across the car: outline in [x, y], centred on `z`. */
export const crossPlate = (m: Mesher, color: THREE.ColorRepresentation, outline: readonly (readonly [number, number])[], z: number, thickness: number): void => {
  m.add(extrude(outline, thickness), color, at(0, 0, z - thickness / 2));
};

/** An upright plate along the car: outline in [z, y], centred on `x`. */
export const sidePlate = (m: Mesher, color: THREE.ColorRepresentation, outline: readonly (readonly [number, number])[], x: number, thickness: number): void => {
  m.add(extrude(outline, thickness), color, at(x + thickness / 2, 0, 0, 0, -Math.PI / 2));
};

/** A tapered stud without its underside: the building block of treads. Base at y = 0. */
export const stud = (width: number, height: number, depth: number, taper: number): THREE.BufferGeometry => {
  const w = width / 2;
  const d = depth / 2;
  const tw = w * taper;
  const td = d * taper;
  const b0: V3 = [-w, 0, -d];
  const b1: V3 = [w, 0, -d];
  const b2: V3 = [w, 0, d];
  const b3: V3 = [-w, 0, d];
  const t0: V3 = [-tw, height, -td];
  const t1: V3 = [tw, height, -td];
  const t2: V3 = [tw, height, td];
  const t3: V3 = [-tw, height, td];
  // Each face counter-clockwise seen from outside.
  const faces: V3[][] = [
    [t0, t3, t2, t1],
    [b0, t0, t1, b1],
    [b1, t1, t2, b2],
    [b2, t2, t3, b3],
    [b3, t3, t0, b0],
  ];
  const position: number[] = [];
  const index: number[] = [];
  faces.forEach((f, i) => {
    for (const p of f) position.push(p[0], p[1], p[2]);
    const o = i * 4;
    index.push(o, o + 1, o + 2, o, o + 2, o + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
};
