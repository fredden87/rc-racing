import * as THREE from 'three';
import { clamp01, lerp } from '@/shared';
import type { Bounds } from './atlas';
import { regionUv, REGIONS, sideUv, SWATCH, swatchUv, topUv } from './atlas';
import type { Dims } from './dims';
import type { BodyShape, Station, WingShape } from './shapes';

/** A rectangle cut out of the shell, seen from above. */
export interface Hole {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
}

/** Control points per half section: sill, lower side, belt, upper side, top edge, deck, centre. */
const POINTS = 7;
/** Where each of them sits in a flat x, y list. */
const P = { SillY: 1, SideY: 3, BeltX: 4, BeltY: 5, DeckX: 10 } as const;

export interface Profile {
  readonly zMin: number;
  readonly zMax: number;
  readonly stations: readonly number[];
  /** Right half of the cross-section at `z` as x, y pairs, x positive. */
  section(z: number): number[];
  /** Height of the shell's upper surface, or -Infinity where the shell does not cover. */
  topAt(z: number, x: number): number;
}

const controls = (s: Station): number[] => [
  s.w0,
  s.y0,
  lerp(s.w0, s.w1, 0.82),
  lerp(s.y0, s.y1, 0.52),
  s.w1,
  s.y1,
  s.rail ? s.w1 * 0.91 : lerp(s.w1, s.w2, 0.3),
  s.rail ? s.y1 + 0.004 : lerp(s.y1, s.y2, 0.66),
  s.w2,
  s.y2,
  s.w2 * 0.56,
  lerp(s.y2, s.yc, 0.76),
  0,
  s.yc,
];

/** Monotone cubic slopes (Fritsch-Carlson): smooth along the car without overshooting a station. */
const slopes = (z: readonly number[], v: readonly number[]): number[] => {
  const n = z.length;
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push(((v[i + 1] as number) - (v[i] as number)) / ((z[i + 1] as number) - (z[i] as number)));
  return z.map((_, i) => {
    if (i === 0) return d[0] as number;
    if (i === n - 1) return d[n - 2] as number;
    const a = d[i - 1] as number;
    const b = d[i] as number;
    if (a * b <= 0) return 0;
    const h0 = (z[i] as number) - (z[i - 1] as number);
    const h1 = (z[i + 1] as number) - (z[i] as number);
    const w1 = 2 * h1 + h0;
    const w2 = h1 + 2 * h0;
    return (w1 + w2) / (w1 / a + w2 / b);
  });
};

export const profileOf = (shape: BodyShape, d: Dims): Profile => {
  const z = shape.stations.map((s) => s.z);
  const rows = shape.stations.map(controls);
  const values = Array.from({ length: POINTS * 2 }, (_, c) => rows.map((r) => r[c] as number));
  const tangents = values.map((v) => slopes(z, v));
  const zMin = z[0] as number;
  const zMax = z[z.length - 1] as number;
  const section = (at: number): number[] => {
    const q = Math.min(zMax, Math.max(zMin, at));
    let i = 0;
    while (i < z.length - 2 && q > (z[i + 1] as number)) i++;
    const h = (z[i + 1] as number) - (z[i] as number);
    const t = (q - (z[i] as number)) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    const out = values.map(
      (v, c) =>
        (2 * t3 - 3 * t2 + 1) * (v[i] as number) +
        (t3 - 2 * t2 + t) * h * (tangents[c]?.[i] as number) +
        (-2 * t3 + 3 * t2) * (v[i + 1] as number) +
        (t3 - t2) * h * (tangents[c]?.[i + 1] as number),
    );
    const arches = shape.arches;
    if (arches) {
      for (const [axle, y] of [
        [d.front.z, arches.frontY],
        [d.rear.z, arches.rearY],
      ] as const) {
        const dz = q - axle;
        if (Math.abs(dz) >= arches.radius) continue;
        const top = y + Math.sqrt(arches.radius * arches.radius - dz * dz);
        out[P.SillY] = Math.max(out[P.SillY] as number, top);
        out[P.SideY] = Math.max(out[P.SideY] as number, (out[P.SillY] as number) + 0.003);
        out[P.BeltY] = Math.max(out[P.BeltY] as number, (out[P.SideY] as number) + 0.003);
      }
    }
    return out;
  };
  return {
    zMin,
    zMax,
    stations: z,
    section,
    topAt: (atZ, x) => {
      if (atZ < zMin || atZ > zMax) return -Infinity;
      const s = section(atZ);
      const ax = Math.abs(x);
      if (ax > (s[P.BeltX] as number)) return -Infinity;
      for (let k: number = P.DeckX; k >= P.BeltX; k -= 2) {
        const outer = s[k] as number;
        if (ax > outer) continue;
        const inner = s[k + 2] as number;
        const t = outer - inner < 1e-6 ? 1 : clamp01((ax - inner) / (outer - inner));
        return lerp(s[k + 3] as number, s[k + 1] as number, t);
      }
      return s[P.BeltY] as number;
    },
  };
};

/** The box every projection is measured in. */
export const boundsOf = (profile: Profile): Bounds => {
  let yMin = Infinity;
  let yMax = -Infinity;
  let xMax = 0;
  for (let i = 0; i <= 80; i++) {
    const s = profile.section(lerp(profile.zMin, profile.zMax, i / 80));
    for (let k = 0; k < POINTS; k++) {
      xMax = Math.max(xMax, s[k * 2] as number);
      yMin = Math.min(yMin, s[k * 2 + 1] as number);
      yMax = Math.max(yMax, s[k * 2 + 1] as number);
    }
  }
  return { zMin: profile.zMin - 0.004, zMax: profile.zMax + 0.004, yMin: yMin - 0.004, yMax: yMax + 0.006, xMax: xMax + 0.008 };
};

const catmull = (a: number, b: number, c: number, d: number, t: number): number =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/** Samples the right half of a section, sill first, centre last. */
const halfSection = (s: readonly number[], samples: number): [number, number][] => {
  const c: [number, number][] = [];
  for (let k = 0; k < POINTS; k++) c.push([s[k * 2] as number, s[k * 2 + 1] as number]);
  const first = c[0] as [number, number];
  const second = c[1] as [number, number];
  const beforeLast = c[POINTS - 2] as [number, number];
  c.unshift([2 * first[0] - second[0], 2 * first[1] - second[1]]);
  c.push([-beforeLast[0], beforeLast[1]]);
  const out: [number, number][] = [];
  for (let k = 0; k < POINTS - 1; k++) {
    const [p0, p1, p2, p3] = [c[k], c[k + 1], c[k + 2], c[k + 3]] as [number, number][];
    for (let j = 0; j < samples; j++) {
      const t = j / samples;
      out.push([catmull(p0![0], p1![0], p2![0], p3![0], t), catmull(p0![1], p1![1], p2![1], p3![1], t)]);
    }
  }
  out.push(c[POINTS] as [number, number]);
  return out;
};

const samplesAlong = (from: number, to: number, step: number, must: readonly number[]): number[] => {
  const fixed = [from, to, ...must.filter((z) => z > from && z < to)].sort((a, b) => a - b);
  const out: number[] = [];
  for (let i = 0; i < fixed.length - 1; i++) {
    const a = fixed[i] as number;
    const b = fixed[i + 1] as number;
    if (b - a < 0.0008) continue;
    const n = Math.max(1, Math.ceil((b - a) / step));
    for (let k = 0; k < n; k++) out.push(lerp(a, b, k / n));
  }
  out.push(to);
  return out;
};

interface Surface {
  readonly position: number[];
  readonly normal: number[];
  readonly uv: number[];
  readonly index: number[];
}

const surface = (): Surface => ({ position: [], normal: [], uv: [], index: [] });

const geometryOf = (s: Surface): THREE.BufferGeometry => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(s.position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(s.normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(s.uv, 2));
  g.setIndex(s.index);
  return g;
};

const insideHole = (holes: readonly Hole[], x: number, z: number): boolean =>
  holes.some((h) => x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1);

/**
 * Skins a grid of rows along z. `strip` picks the projection of each column. Columns must run from
 * the car's right to its left over the top, which makes the faces point outwards.
 */
const skin = (
  out: Surface,
  rows: readonly (readonly (readonly [number, number])[])[],
  zs: readonly number[],
  strip: (column: number) => number,
  uvOf: (strip: number, x: number, y: number, z: number) => [number, number],
  holes: readonly Hole[],
): void => {
  const cols = rows[0]?.length ?? 0;
  const point = (i: number, j: number): THREE.Vector3 => {
    const p = rows[i]?.[j] as readonly [number, number];
    return new THREE.Vector3(p[0], p[1], zs[i] as number);
  };
  const normals = Array.from({ length: rows.length * cols }, () => new THREE.Vector3());
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < cols - 1; j++) {
      const a = point(i, j);
      // Cross of the diagonals: an area-weighted normal of the whole quad.
      e1.subVectors(point(i + 1, j + 1), a);
      e2.subVectors(point(i, j + 1), point(i + 1, j));
      const n = e1.cross(e2);
      for (const k of [i * cols + j, (i + 1) * cols + j, i * cols + j + 1, (i + 1) * cols + j + 1]) normals[k]?.add(n);
    }
  const maps = new Map<number, number>();
  const vertex = (s: number, i: number, j: number): number => {
    const key = (s * rows.length + i) * cols + j;
    let v = maps.get(key);
    if (v === undefined) {
      v = out.position.length / 3;
      maps.set(key, v);
      const p = point(i, j);
      const n = (normals[i * cols + j] as THREE.Vector3).clone().normalize();
      out.position.push(p.x, p.y, p.z);
      out.normal.push(n.x, n.y, n.z);
      out.uv.push(...uvOf(s, p.x, p.y, p.z));
    }
    return v;
  };
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < cols - 1; j++) {
      const x = ((rows[i]?.[j]?.[0] ?? 0) + (rows[i + 1]?.[j + 1]?.[0] ?? 0)) / 2;
      if (insideHole(holes, x, ((zs[i] as number) + (zs[i + 1] as number)) / 2)) continue;
      const s = strip(j);
      const a = vertex(s, i, j);
      const b = vertex(s, i + 1, j);
      const c = vertex(s, i + 1, j + 1);
      const d = vertex(s, i, j + 1);
      out.index.push(a, b, d, b, c, d);
    }
};

/** Closes the open end of a loft with a flat face. `facing` is +1 for the nose, -1 for the tail. */
const cap = (out: Surface, ring: readonly (readonly [number, number])[], z: number, facing: 1 | -1, xMax: number): void => {
  const ys = ring.map((p) => p[1]);
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const region = facing > 0 ? REGIONS.nose : REGIONS.tail;
  const push = (x: number, y: number): void => {
    out.position.push(x, y, z);
    out.normal.push(0, 0, facing);
    out.uv.push(...regionUv(region, clamp01((facing * x + xMax) / (2 * xMax)), clamp01((hi - y) / Math.max(1e-4, hi - lo))));
  };
  const base = out.position.length / 3;
  for (const [x, y] of ring) push(x, y);
  // The end of a truck bed is hollow: a fan from the middle would fold over itself there.
  const points = ring.map(([x, y]) => new THREE.Vector2(x, y));
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(points, []) as [number, number, number][]) {
    const [a, b, c] = [points[i], points[j], points[k]];
    if (!a || !b || !c) continue;
    const turn = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    if (turn * facing > 0) out.index.push(base + i, base + j, base + k);
    else out.index.push(base + i, base + k, base + j);
  }
};

export interface Detail {
  readonly step: number;
  readonly samples: number;
}

/** The painted body: one smooth skin lofted through the cross-sections, with cut-outs. */
export const loftShell = (profile: Profile, d: Dims, shape: BodyShape, bounds: Bounds, holes: readonly Hole[], detail: Detail): THREE.BufferGeometry => {
  const must = [...profile.stations, ...holes.flatMap((h) => [h.z0, h.z1])];
  if (shape.arches)
    for (const axle of [d.front.z, d.rear.z]) {
      const r = shape.arches.radius;
      must.push(axle - r, axle - r * 0.93, axle, axle + r * 0.93, axle + r);
    }
  const zs = samplesAlong(profile.zMin, profile.zMax, detail.step, must);
  const rows = zs.map((z) => {
    const half = halfSection(profile.section(z), detail.samples);
    const right = half.map(([x, y]) => [-x, y] as const);
    const left = half.slice(0, -1).reverse();
    return [...right, ...left];
  });
  const cols = rows[0]?.length ?? 0;
  const edge = 4 * detail.samples;
  const out = surface();
  skin(
    out,
    rows,
    zs,
    (j) => (j < edge ? 0 : j >= cols - 1 - edge ? 2 : 1),
    (s, x, y, z) => (s === 1 ? topUv(bounds, z, x) : sideUv(bounds, s === 0 ? -1 : 1, z, y)),
    holes,
  );
  cap(out, rows[0] ?? [], profile.zMin, -1, bounds.xMax);
  cap(out, rows[rows.length - 1] ?? [], profile.zMax, 1, bounds.xMax);
  return geometryOf(out);
};

/** The pods beside a buggy's cab, one per side asked for. */
export const loftPods = (d: Dims, shape: BodyShape, bounds: Bounds, sides: readonly number[], holes: readonly Hole[]): THREE.BufferGeometry | null => {
  const pods = shape.pods;
  if (!pods || sides.length === 0) return null;
  const zs = samplesAlong(pods.from, pods.to, (pods.to - pods.from) / 10, holes.flatMap((h) => [h.z0, h.z1]));
  const out = surface();
  for (const side of sides) {
    const rows = zs.map((z) => {
      const t = (z - pods.from) / (pods.to - pods.from);
      // Both ends taper in towards the cab.
      const full = clamp01(Math.min(t, 1 - t) * 4);
      const outer = lerp(pods.inner + 0.008, pods.outer, Math.sqrt(full));
      const top = d.deck + (pods.top - d.deck) * (0.55 + 0.45 * full);
      const row: [number, number][] = [
        [side * pods.inner, top + 0.004],
        [side * lerp(pods.inner, outer, 0.55), top + 0.001],
        [side * outer * 0.95, top - 0.003],
        [side * outer, top - 0.011],
        [side * outer * 0.97, d.deck - 0.002],
      ];
      return side > 0 ? row : row.reverse();
    });
    skin(
      out,
      rows,
      zs,
      (j) => ((side > 0 ? j : 3 - j) < 2 ? 1 : side > 0 ? 2 : 0),
      (s, x, y, z) => (s === 1 ? topUv(bounds, z, x) : sideUv(bounds, side, z, y)),
      holes,
    );
  }
  return geometryOf(out);
};

/** Gives every vertex of a part the same plain paint. */
export const painted = (geometry: THREE.BufferGeometry, swatch: number): THREE.BufferGeometry => {
  const count = geometry.getAttribute('position').count;
  const uv = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) uv.set(swatchUv(swatch, i), i * 2);
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geometry;
};

/** The fin along the back of a buggy shell. */
export const finGeometry = (profile: Profile, shape: BodyShape): THREE.BufferGeometry => {
  const from = shape.greenhouse.roofRear + 0.004;
  const to = profile.zMin + 0.006;
  const points: THREE.Vector2[] = [];
  for (let i = 0; i <= 6; i++) {
    const z = lerp(from, to, i / 6);
    points.push(new THREE.Vector2(z, profile.topAt(z, 0) - 0.003));
  }
  points.push(new THREE.Vector2(to - 0.004, profile.topAt(to, 0) + 0.03));
  points.push(new THREE.Vector2(lerp(from, to, 0.45), profile.topAt(lerp(from, to, 0.45), 0) + 0.014));
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(points), { depth: 0.002, bevelEnabled: false });
  g.translate(0, 0, -0.001);
  // Shape x is the car's z: turn the plate to stand along the car.
  g.rotateY(-Math.PI / 2);
  return painted(g, SWATCH.accent);
};

/** Aerofoil section as fractions of the chord, leading edge first: top, then bottom. */
const TOP: readonly (readonly [number, number])[] = [
  [0.5, 0],
  [0.36, 0.09],
  [0.1, 0.13],
  [-0.22, 0.09],
  [-0.46, 0.1],
  [-0.5, 0.17],
];
const BOTTOM: readonly (readonly [number, number])[] = [
  [-0.5, 0.17],
  [-0.44, 0.03],
  [-0.18, -0.01],
  [0.14, -0.04],
  [0.4, -0.03],
  [0.5, 0],
];

const WING_ANGLE = 0.14;

/** A wing with end plates, ready placed. The upper face of one with lettering has its own space in the paint. */
export const wingGeometries = (wing: WingShape, lettered = true): THREE.BufferGeometry[] => {
  const { chord, span } = wing;
  const half = (profile: readonly (readonly [number, number])[], top: boolean): THREE.BufferGeometry => {
    const out = surface();
    for (const x of [-span / 2, span / 2])
      for (const [u, v] of profile) {
        out.position.push(x, v * chord, u * chord);
        // Read from behind the car: the right of the lettering is the car's right.
        out.uv.push(...(top ? regionUv(REGIONS.wing, 0.5 - x / span, clamp01(0.5 - u)) : swatchUv(SWATCH.accent, out.uv.length / 2)));
      }
    const n = profile.length;
    for (let j = 0; j < n - 1; j++) out.index.push(j, n + j, j + 1, n + j, n + j + 1, j + 1);
    out.normal.push(...new Array<number>(out.position.length).fill(0));
    const g = geometryOf(out);
    g.computeVertexNormals();
    return g;
  };
  const h = wing.plate;
  const plate = (x: number): THREE.BufferGeometry => {
    const outline = [
      [chord * 0.6, -0.003],
      [chord * 0.45, h * 0.45],
      [-chord * 0.64, h * 0.68],
      [-chord * 0.64, -h * 0.32],
      [chord * 0.1, -h * 0.32],
    ].map(([z, y]) => new THREE.Vector2(z, y));
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(outline), { depth: 0.0022, bevelEnabled: false });
    g.rotateY(-Math.PI / 2);
    g.translate(x + 0.0011, 0, 0);
    return painted(g, SWATCH.trim);
  };
  const parts = [half(TOP, lettered), half(BOTTOM, false), plate(-span / 2), plate(span / 2)];
  for (const g of parts) {
    g.rotateX(WING_ANGLE);
    g.translate(0, wing.y, wing.z);
  }
  return parts;
};
