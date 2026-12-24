import * as THREE from 'three';
import { noise2 } from '@/shared';
import type { Barrier } from '@/shared';
import type { Site } from './kit';
import { linePoint, projection } from './kit';

type Style = 'pipe' | 'whiteboard' | 'clayboard' | 'hose' | 'curb';

interface Point {
  x: number;
  y: number;
  z: number;
  /** Distance along this run of edging. */
  d: number;
}

interface Run {
  readonly points: Point[];
  /** Inside of the lap, which is to the right on a clockwise track. */
  readonly inner: boolean;
}

/** Joins the barrier segments, which come wall by wall, into unbroken runs sampled evenly. */
const runs = (site: Site, spacing: number): Run[] => {
  const chains: Barrier[][] = [];
  let chain: Barrier[] = [];
  for (const b of site.track.barriers.all) {
    if (b.top > 10) continue;
    const last = chain[chain.length - 1];
    if (!last || last.bx !== b.ax || last.bz !== b.az) {
      chain = [b];
      chains.push(chain);
    } else chain.push(b);
  }
  const probe = projection();
  const line = linePoint();
  return chains.map((list) => {
    const corners = [{ x: list[0]?.ax ?? 0, z: list[0]?.az ?? 0 }, ...list.map((b) => ({ x: b.bx, z: b.bz }))];
    const points: Point[] = [];
    let walked = 0;
    let next = 0;
    let insideVotes = 0;
    const add = (x: number, z: number, d: number): void => {
      points.push({ x, y: site.track.ground.heightAt(x, z), z, d });
    };
    for (let i = 1; i < corners.length; i++) {
      const a = corners[i - 1] as { x: number; z: number };
      const b = corners[i] as { x: number; z: number };
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      while (next <= walked + l && l > 0) {
        const t = (next - walked) / l;
        add(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, next);
        next += spacing;
      }
      walked += l;
      if (i % 4 === 1) {
        site.track.center.project(b.x, b.z, probe);
        site.track.center.at(probe.s, line);
        insideVotes += probe.offset < 0 ? 1 : -1;
      }
    }
    const end = corners[corners.length - 1] as { x: number; z: number };
    const tail = points[points.length - 1];
    if (!tail || walked - tail.d > 0.01) add(end.x, end.z, walked);
    return { points, inner: insideVotes >= 0 };
  });
};

/** Grows triangle strips of one cross section along runs of points. */
class Strip {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  private readonly uv: number[] = [];
  private readonly idx: number[] = [];
  private readonly color = new THREE.Color();

  private vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number): void {
    this.pos.push(x, y, z);
    this.nor.push(nx, ny, nz);
    this.col.push(this.color.r, this.color.g, this.color.b);
    this.uv.push(u, v);
  }

  /** Unit vector sideways from the direction of travel at point i. */
  private side(points: readonly Point[], i: number): [number, number] {
    const a = points[Math.max(0, i - 1)] as Point;
    const b = points[Math.min(points.length - 1, i + 1)] as Point;
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return [-(b.z - a.z) / l, (b.x - a.x) / l];
  }

  /** A round pipe lying on the ground, with closed ends. */
  pipe(points: readonly Point[], radius: number, sides: number, period: number, colorAt: (side: number) => string, sway: number): void {
    if (points.length < 2) return;
    const start = this.pos.length / 3;
    const centre = (i: number): [number, number, number, number, number] => {
      const p = points[i] as Point;
      const [sx, sz] = this.side(points, i);
      // A hose never lies quite straight.
      const off = noise2(p.d * 2.4, p.x * 0.3, 83) * sway;
      return [p.x + sx * off, p.y + radius * 0.92, p.z + sz * off, sx, sz];
    };
    for (let i = 0; i < points.length; i++) {
      const [x, y, z, sx, sz] = centre(i);
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * Math.PI * 2;
        const c = Math.cos(a);
        const s = Math.sin(a);
        this.color.set(colorAt(j % sides));
        this.vertex(x + sx * c * radius, y + s * radius, z + sz * c * radius, sx * c, s, sz * c, (points[i] as Point).d / period, j / sides);
      }
    }
    const ring = sides + 1;
    for (let i = 0; i < points.length - 1; i++)
      for (let j = 0; j < sides; j++) {
        const a = start + i * ring + j;
        this.idx.push(a, a + ring, a + 1, a + ring, a + ring + 1, a + 1);
      }
    for (const end of [0, points.length - 1]) {
      const [x, y, z, sx, sz] = centre(end);
      // Along the run: forwards at the last point, backwards at the first.
      const dir = end === 0 ? -1 : 1;
      const tx = sz * dir;
      const tz = -sx * dir;
      this.color.set('#08090a');
      const hub = this.pos.length / 3;
      this.vertex(x, y, z, tx, 0, tz, 0, 0);
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * Math.PI * 2;
        this.vertex(x + sx * Math.cos(a) * radius, y + Math.sin(a) * radius, z + sz * Math.cos(a) * radius, tx, 0, tz, 0, 0);
      }
      for (let j = 1; j <= sides; j++) {
        if (end === 0) this.idx.push(hub, hub + j, hub + j + 1);
        else this.idx.push(hub, hub + j + 1, hub + j);
      }
    }
  }

  /**
   * A solid profile: corners as [sideways, up] pairs running counter-clockwise, extruded in blocks so
   * each block can have its own paint.
   */
  extrude(points: readonly Point[], profile: readonly (readonly [number, number])[], colorAt: (d: number, face: number) => string): void {
    for (let i = 0; i < points.length - 1; i++) {
      const p = points[i] as Point;
      const q = points[i + 1] as Point;
      const [psx, psz] = this.side(points, i);
      const [qsx, qsz] = this.side(points, i + 1);
      for (let e = 0; e < profile.length - 1; e++) {
        const [s0, y0] = profile[e] as readonly [number, number];
        const [s1, y1] = profile[e + 1] as readonly [number, number];
        const l = Math.hypot(s1 - s0, y1 - y0) || 1;
        const ns = (y1 - y0) / l;
        const ny = -(s1 - s0) / l;
        this.color.set(colorAt(p.d, e));
        const start = this.pos.length / 3;
        this.vertex(p.x + psx * s0, p.y + y0, p.z + psz * s0, psx * ns, ny, psz * ns, 0, 0);
        this.vertex(q.x + qsx * s0, q.y + y0, q.z + qsz * s0, qsx * ns, ny, qsz * ns, 1, 0);
        this.vertex(p.x + psx * s1, p.y + y1, p.z + psz * s1, psx * ns, ny, psz * ns, 0, 1);
        this.vertex(q.x + qsx * s1, q.y + y1, q.z + qsz * s1, qsx * ns, ny, qsz * ns, 1, 1);
        this.idx.push(start, start + 1, start + 2, start + 1, start + 3, start + 2);
      }
    }
    // Close both ends so a run never looks hollow.
    for (const end of [0, points.length - 1]) {
      const p = points[end] as Point;
      const [sx, sz] = this.side(points, end);
      const dir = end === 0 ? -1 : 1;
      this.color.set(colorAt(p.d, 0));
      const start = this.pos.length / 3;
      for (const [s, y] of profile) this.vertex(p.x + sx * s, p.y + y, p.z + sz * s, sz * dir, 0, -sx * dir, 0, 0);
      for (let k = 1; k < profile.length - 1; k++) {
        if (end === 0) this.idx.push(start, start + k, start + k + 1);
        else this.idx.push(start, start + k + 1, start + k);
      }
    }
  }

  mesh(material: THREE.Material): THREE.Mesh | null {
    if (this.idx.length === 0) {
      material.dispose();
      return null;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setIndex(this.idx);
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

/** Ridges of corrugated drain pipe, as a normal map repeating along the pipe. */
const ridges = (): THREE.DataTexture => {
  const w = 16;
  const data = new Uint8Array(w * 4 * 4);
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < w; x++) {
      const slope = Math.sin((x / w) * Math.PI * 2) * 0.75;
      const l = Math.hypot(slope, 1);
      data.set([Math.round((slope / l) * 127 + 128), 128, Math.round((1 / l) * 127 + 128), 255], (y * w + x) * 4);
    }
  const t = new THREE.DataTexture(data, w, 4);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
};

const RECT = (halfWidth: number, top: number): readonly (readonly [number, number])[] => [
  [halfWidth, -0.02],
  [halfWidth, top],
  [-halfWidth, top],
  [-halfWidth, -0.02],
];

export const createEdging = (site: Site, root: THREE.Object3D): void => {
  const { def } = site.track;
  const low = site.quality === 'low';
  const pipes = new Strip();
  const painted = new Strip();
  const styleOf = (inner: boolean): Style => {
    if (def.edge === 'board') return def.venue === 'claypark' ? 'clayboard' : 'whiteboard';
    // Clay park practice: pipe on the inside of the lap, boards round the outside.
    if (def.venue === 'claypark' && !inner) return 'clayboard';
    return def.edge;
  };
  for (const run of runs(site, low ? 0.26 : 0.14)) {
    const style = styleOf(run.inner);
    if (style === 'pipe') pipes.pipe(run.points, 0.04, low ? 6 : 10, 0.028, () => '#17181b', 0);
    else if (style === 'hose') painted.pipe(run.points, 0.024, low ? 5 : 8, 1, (side) => (side === 2 ? '#e3b82a' : '#2e7440'), 0.022);
    else if (style === 'whiteboard')
      painted.extrude(run.points, RECT(0.012, 0.11), (d, face) => (face === 1 ? '#f26a1b' : Math.floor(d / 1.2) % 3 === 0 ? '#23344f' : '#e9e6dc'));
    else if (style === 'clayboard')
      painted.extrude(run.points, RECT(0.014, 0.092), (d) => {
        const plank = Math.floor(d / 1.6);
        return plank % 7 === 3 ? '#c8502a' : plank % 2 === 0 ? '#d9d3c2' : '#c7bfa8';
      });
    else
      painted.extrude(
        run.points,
        [
          [0.045, -0.02],
          [0.032, 0.05],
          [0.012, 0.062],
          [-0.012, 0.062],
          [-0.032, 0.05],
          [-0.045, -0.02],
        ],
        (d) => (Math.floor(d / 0.28) % 2 === 0 ? '#c9342a' : '#eeeae0'),
      );
  }
  const corrugated = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, normalMap: ridges(), normalScale: new THREE.Vector2(1, 1) });
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  for (const mesh of [pipes.mesh(corrugated), painted.mesh(paint)]) if (mesh) root.add(mesh);
};

/** Low tapered dots just inside the inner edge of every corner; cars can clip over them. */
export const cornerDots = (site: Site, add: (x: number, y: number, z: number) => void): void => {
  const p = linePoint();
  const { center } = site.track;
  for (let s = 0; s < center.length; s += 0.55) {
    center.at(s, p);
    if (Math.abs(p.curvature) < 0.3) continue;
    const inside = Math.sign(p.curvature) * (p.half - 0.15);
    const spot = site.beside(s, inside);
    add(spot.x, spot.y, spot.z);
  }
};
