import * as THREE from 'three';
import type { Rng } from '@/shared';
import { createRng, noise2 } from '@/shared';
import { canvasTexture } from '@/shared/render';
import { surfaceIndex } from '@/features/surfaces';
import type { Wind } from './cloth';
import type { Builder, Shapes, Site } from './kit';
import { projection } from './kit';

interface Plant {
  x: number;
  y: number;
  z: number;
  size: number;
  /** Height relative to width. */
  tall: number;
  yaw: number;
  color: THREE.Color;
  tilt?: number;
}

const CHUNK = 12;

/** One instanced mesh per square of ground, so plants behind the camera are not drawn. */
const scatter = (root: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, plants: readonly Plant[]): void => {
  if (plants.length === 0) {
    geometry.dispose();
    material.dispose();
    return;
  }
  const chunks = new Map<string, Plant[]>();
  for (const p of plants) {
    const key = `${Math.floor(p.x / CHUNK)},${Math.floor(p.z / CHUNK)}`;
    const list = chunks.get(key);
    if (list) list.push(p);
    else chunks.set(key, [p]);
  }
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  for (const list of chunks.values()) {
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((p, i) => {
      q.setFromEuler(e.set(p.tilt ?? 0, p.yaw, 0, 'YXZ'));
      mesh.setMatrixAt(i, m.compose(at.set(p.x, p.y, p.z), q, size.set(p.size, p.size * p.tall, p.size)));
      mesh.setColorAt(i, p.color);
    });
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    root.add(mesh);
  }
};

/** A tuft of bent blades of height 1, darker at the root. */
const tuft = (blades: number, spread: number, rng: Rng): THREE.BufferGeometry => {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (let b = 0; b < blades; b++) {
    const angle = (b / blades) * Math.PI * 2 + rng.range(-0.5, 0.5);
    const cx = Math.cos(angle);
    const cz = Math.sin(angle);
    const root = rng.range(0, spread * 0.6);
    const bend = rng.range(0.15, spread);
    const h = rng.range(0.6, 1);
    const w = rng.range(0.07, 0.11);
    const start = pos.length / 3;
    const point = (out: number, y: number, side: number, shade: number): void => {
      pos.push(cx * out - cz * side, y, cz * out + cx * side);
      // Lit mostly like the ground they grow from, leaning a little outwards.
      nor.push(cx * 0.35, 0.93, cz * 0.35);
      col.push(shade, shade, shade);
    };
    point(root, 0, -w, 0.45);
    point(root, 0, w, 0.45);
    point(root + bend * 0.35, h * 0.62, -w * 0.7, 0.85);
    point(root + bend * 0.35, h * 0.62, w * 0.7, 0.85);
    point(root + bend, h, 0, 1.25);
    idx.push(start, start + 1, start + 2, start + 2, start + 1, start + 3, start + 2, start + 3, start + 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  return geo;
};

/** Three round leaflets on a short stalk, height 1. */
const clover = (): THREE.BufferGeometry => {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (let l = 0; l < 3; l++) {
    const a = (l / 3) * Math.PI * 2;
    const cx = Math.cos(a) * 0.55;
    const cz = Math.sin(a) * 0.55;
    const start = pos.length / 3;
    pos.push(cx * 0.1, 0.9, cz * 0.1);
    nor.push(0, 1, 0);
    col.push(1.25, 1.25, 1.25);
    for (let k = 0; k <= 4; k++) {
      const t = a - 1 + (k / 4) * 2;
      const r = k === 2 ? 0.95 : 1.1;
      pos.push(Math.cos(t) * r, 1, Math.sin(t) * r);
      nor.push(Math.cos(t) * 0.2, 0.98, Math.sin(t) * 0.2);
      col.push(0.85, 0.85, 0.85);
    }
    for (let k = 1; k <= 4; k++) idx.push(start, start + k + 1, start + k);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  return geo;
};

/** Vertex wind for anything instanced; `bend` is the sway of the tip in local units. */
const swaying = (material: THREE.MeshStandardMaterial, wind: Wind, bend: number): THREE.MeshStandardMaterial => {
  material.onBeforeCompile = (shader) => {
    shader.uniforms['uTime'] = wind.uTime;
    shader.uniforms['uBend'] = { value: bend };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uBend;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
        vec3 ip = instanceMatrix[3].xyz;
        float gust = sin(uTime * 1.6 + ip.x * 0.7 + ip.z * 0.5) * 0.65 + sin(uTime * 4.1 + ip.x * 3.1 - ip.z * 2.3) * 0.35;
        float lever = clamp(position.y, -1.0, 1.0);
        transformed.x += gust * lever * lever * uBend;
        transformed.z += gust * lever * lever * uBend * 0.6;
        #endif`,
      );
    // Blades are lit the same from both sides.
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      // Against the sun a leaf is no pale mirror: the light comes through it, warm and green, most of all at the rim of a crown.
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90 = 0.08;')
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        vec3 sunward = directionalLights[0].direction;
        float against = pow(max(dot(-normalize(vViewPosition), sunward), 0.0), 3.0);
        float thin = smoothstep(-0.7, 0.5, dot(normal, sunward));
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.42, 0.5, 0.16) * directionalLights[0].color * against * thin;
        #endif`,
      );
  };
  material.customProgramCacheKey = () => 'tenths-sway';
  return material;
};

/** Takes the light from the instance's `aOut` direction instead of the card's own face. */
const roundLit = (material: THREE.MeshStandardMaterial, leaves: Leaves): THREE.MeshStandardMaterial => {
  const sway = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    sway(shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', 'attribute vec3 aOut;\n#include <common>')
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\ntransformedNormal = normalize(normalMatrix * aOut);');
    // No sun shines through a bough with snow on it.
    if (leaves === 'needles') shader.fragmentShader = shader.fragmentShader.replace('vec3(0.42, 0.5, 0.16)', 'vec3(0.12)');
  };
  material.customProgramCacheKey = () => `tenths-canopy-${leaves}`;
  return material;
};

/** What a card shows: sprays of broad leaves, or thick ones of needles, those in grey so that snow can lie on them. */
export type Leaves = 'broad' | 'needles';

const leafTexture = (leaves: Leaves): THREE.CanvasTexture =>
  canvasTexture(512, 512, (g) => {
    g.clearRect(0, 0, 512, 512);
    const rng = createRng(91);
    const needles = leaves === 'needles';
    /** A pointed leaf with a pale rib, `long` from stalk to tip. */
    const leaf = (x: number, y: number, a: number, long: number, light: number): void => {
      const cx = Math.cos(a);
      const cy = Math.sin(a);
      const wide = long * (needles ? 0.13 : 0.34);
      g.fillStyle = needles ? `rgb(${Math.round(light * 2.2)}, ${Math.round(light * 2.2)}, ${Math.round(light * 2.2)})` : `rgb(${Math.round(light * 2)}, ${Math.round(light * 2.4)}, ${Math.round(light * 1.6)})`;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + cx * long * 0.45 - cy * wide, y + cy * long * 0.45 + cx * wide, x + cx * long, y + cy * long);
      g.quadraticCurveTo(x + cx * long * 0.45 + cy * wide, y + cy * long * 0.45 - cx * wide, x, y);
      g.fill();
    };
    // Twigs that fan out from the middle to unequal lengths, with sky between them: seen from afar a card must not melt into a disc.
    const twigs = Array.from({ length: needles ? 29 : 17 }, (_, i) => ({ a: (i / (needles ? 29 : 17)) * Math.PI * 2 + rng.range(-0.2, 0.2), r: i % 3 === 0 ? rng.range(215, 240) : rng.range(105, 190), bend: rng.range(-0.5, 0.5) }));
    for (let layer = 0; layer < 3; layer++) {
      for (const twig of twigs) {
        const n = Math.round(twig.r / 7.5);
        for (let i = 1; i <= n; i++) {
          const t = i / n;
          const a = twig.a + twig.bend * t * t;
          const x = 256 + Math.cos(a) * twig.r * t + rng.range(-9, 9);
          const y = 256 + Math.sin(a) * twig.r * t + rng.range(-9, 9);
          const side = (i + layer) % 2 === 0 ? 1 : -1;
          leaf(x, y, a + side * rng.range(0.35, 1.25), rng.range(17, 27) * (needles ? 1.7 : 1) * (1.1 - 0.3 * t), 60 + 18 * layer + rng.range(-9, 13));
        }
      }
    }
  });

/** Foliage clumps as alpha-tested cards, gathered and drawn in one go. */
export interface Canopy {
  /** Cards on and inside an ellipsoid. `coarse` above 1 fills a distant crown with fewer, larger ones. */
  crown(x: number, y: number, z: number, rx: number, ry: number, rz: number, cards: number, tint: string, coarse?: number): void;
  /** A clipped surface of leaves, `wide` by `tall`, round a middle point: upright and looking along `yaw`, or lying flat. */
  clipped(x: number, y: number, z: number, yaw: number, wide: number, tall: number, flat: boolean, cards: number, tint: string): void;
  finish(root: THREE.Object3D, wind: Wind): void;
}

export const createCanopy = (rng: Rng, leaves: Leaves = 'broad'): Canopy => {
  const cards: { m: THREE.Matrix4; c: THREE.Color; out: THREE.Vector3 }[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  return {
    crown: (x, y, z, rx, ry, rz, count, tint, coarse = 1) => {
      for (let i = 0; i < count; i++) {
        const u = rng.range(-1, 1);
        const a = rng.range(0, Math.PI * 2);
        const ring = Math.sqrt(1 - u * u);
        const d = rng.range(0.75, 1.08);
        at.set(x + Math.cos(a) * ring * rx * d, y + u * ry * d, z + Math.sin(a) * ring * rz * d);
        q.setFromEuler(e.set(rng.range(-0.9, 0.2), rng.range(0, Math.PI * 2), rng.range(-0.5, 0.5), 'YXZ'));
        const s = Math.max(0.16, Math.min(rx, rz) * rng.range(0.5, 0.8) * coarse);
        // Deep leaves and the underside sit in the crown's own shade.
        const shade = (0.42 + 0.62 * ((u + 1) / 2)) * (0.7 + 0.35 * ((d - 0.75) / 0.33)) * rng.range(0.85, 1.2);
        const out = new THREE.Vector3((Math.cos(a) * ring) / rx, u / ry + 0.25 / ry, (Math.sin(a) * ring) / rz).normalize();
        cards.push({ m: new THREE.Matrix4().compose(at, q, size.set(s, s, s)), c: new THREE.Color(tint).multiplyScalar(shade * 1.25), out });
      }
    },
    clipped: (x, y, z, yaw, wide, tall, flat, count, tint) => {
      const nx = Math.sin(yaw);
      const nz = Math.cos(yaw);
      for (let i = 0; i < count; i++) {
        const u = rng.range(-0.5, 0.5) * wide;
        // Spread evenly up the face, so no part of it stays bare.
        const v = ((i + rng.next()) / count - 0.5) * tall;
        const deep = rng.range(-0.05, 0.025);
        if (flat) at.set(x + nz * u + nx * v, y + deep, z - nx * u + nz * v);
        else at.set(x + nz * u + nx * deep, y + v, z - nx * u + nz * deep);
        q.setFromEuler(e.set(flat ? -Math.PI / 2 + rng.range(-0.45, 0.45) : rng.range(-0.5, 0.35), yaw + rng.range(-0.5, 0.5), rng.range(-Math.PI, Math.PI), 'YXZ'));
        const s = rng.range(0.2, 0.32);
        // Darker towards the foot and where a leaf sits deeper.
        const shade = (flat ? 1 : 0.6 + 0.42 * (v / tall + 0.5)) * (0.82 + 4 * (deep + 0.05)) * rng.range(0.85, 1.18);
        const out = new THREE.Vector3(nx * (flat ? 0.2 : 1), flat ? 1 : 0.3, nz * (flat ? 0.2 : 1)).normalize();
        cards.push({ m: new THREE.Matrix4().compose(at, q, size.set(s, s, s)), c: new THREE.Color(tint).multiplyScalar(shade * 1.25), out });
      }
    },
    finish: (root, wind) => {
      if (cards.length === 0) return;
      const geo = new THREE.PlaneGeometry(1, 1);
      // Every card is lit by its place on the crown, so a tree has a sunny and a shaded side.
      geo.setAttribute('aOut', new THREE.InstancedBufferAttribute(new Float32Array(cards.flatMap((c) => c.out.toArray())), 3));
      const material = roundLit(swaying(
        new THREE.MeshStandardMaterial({ map: leafTexture(leaves), alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.85 }),
        wind,
        0.12,
      ), leaves);
      const mesh = new THREE.InstancedMesh(geo, material, cards.length);
      cards.forEach((card, i) => {
        mesh.setMatrixAt(i, card.m);
        mesh.setColorAt(i, card.c);
      });
      mesh.computeBoundingSphere();
      root.add(mesh);
    },
  };
};

export type TreeKind = 'broad' | 'birch' | 'poplar' | 'bush';

/** A tree with its trunk in the merged wood and its leaves in the canopy. */
export const tree = (matte: Builder, shapes: Shapes, canopy: Canopy, rng: Rng, kind: TreeKind, x: number, y: number, z: number, height: number, tint: string): void => {
  matte.frame(x, y, z);
  // No two trees are quite the same green.
  const green = new THREE.Color(tint).offsetHSL(rng.range(-0.025, 0.02), rng.range(-0.06, 0.06), rng.range(-0.035, 0.035));
  const hex = (c: THREE.Color): string => `#${c.getHexString()}`;
  // The inside of the crown: leaves in the shade, so gaps between the outer ones never read as holes.
  const shadowed = hex(green.clone().multiplyScalar(0.55));
  const lit = hex(green);
  if (kind === 'broad') {
    const spread = height * rng.range(0.27, 0.36);
    const lean = rng.range(-0.15, 0.15);
    matte.link(shapes.taper, '#4a3b2c', 0, -0.2, 0, lean, height * 0.55, rng.range(-0.15, 0.15), height * 0.036);
    const boughs = 5;
    const turn = rng.range(0, Math.PI * 2);
    for (let i = 0; i < boughs; i++) {
      const a = turn + (i / boughs) * Math.PI * 2 + rng.range(-0.35, 0.35);
      const out = spread * rng.range(0.55, 0.9);
      const ox = Math.cos(a) * out;
      const oz = Math.sin(a) * out;
      const cy = height * rng.range(0.5, 0.76);
      const r = spread * rng.range(0.46, 0.66);
      matte.link(shapes.taper, '#4a3b2c', lean * 0.7, height * rng.range(0.3, 0.42), 0, ox, cy, oz, height * 0.014);
      canopy.crown(x + ox, y + cy, z + oz, r * 0.62, r * 0.5, r * 0.62, 12, shadowed, 1.5);
      canopy.crown(x + ox, y + cy, z + oz, r, r * 0.78, r, 38, lit, 1.15);
    }
    canopy.crown(x, y + height * 0.7, z, spread * 0.5, spread * 0.5, spread * 0.5, 14, shadowed, 1.4);
    canopy.crown(x + rng.range(-0.2, 0.2) * spread, y + height * 0.85, z + rng.range(-0.2, 0.2) * spread, spread * 0.68, spread * 0.55, spread * 0.68, 46, lit);
  } else if (kind === 'birch') {
    // A white stem right up through an airy crown, wider in the middle, the lowest twigs hanging.
    const lx = rng.range(-0.06, 0.06) * height;
    const lz = rng.range(-0.06, 0.06) * height;
    matte.link(shapes.taper, '#d8d4c8', 0, -0.2, 0, lx, height * 0.9, lz, height * 0.017);
    for (let i = 0; i < 7; i++) {
      const at = rng.range(0.08, 0.5);
      matte.part(shapes.box, '#3a352f', lx * at, height * at, lz * at, height * 0.026 * (1 - at * 0.5), height * rng.range(0.003, 0.008), height * 0.026 * (1 - at * 0.5), rng.range(0, 1.5));
    }
    const pale = hex(green.clone().offsetHSL(-0.02, 0.02, 0.05));
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      const a = i * 2.4 + rng.range(-0.4, 0.4);
      const wide = height * (0.17 * Math.sin(Math.PI * (0.22 + 0.7 * t)) + 0.02);
      const cy = height * (0.38 + 0.56 * t);
      canopy.crown(x + lx * t + Math.cos(a) * wide * 0.7, y + cy, z + lz * t + Math.sin(a) * wide * 0.7, wide * 0.85, wide * 1.05, wide * 0.85, 24, i % 4 === 1 ? shadowed : pale, 1.25);
    }
  } else if (kind === 'poplar') {
    matte.link(shapes.taper, '#5b5142', 0, -0.2, 0, 0, height * 0.7, 0, height * 0.02);
    const wide = height * rng.range(0.085, 0.11);
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const r = wide * (0.55 + 0.6 * Math.sin(Math.PI * (0.18 + 0.72 * t)));
      const cy = y + height * (0.14 + 0.78 * t);
      canopy.crown(x, cy, z, r * 0.6, height * 0.08, r * 0.6, 7, shadowed, 2);
      canopy.crown(x + rng.range(-0.2, 0.2) * wide, cy, z + rng.range(-0.2, 0.2) * wide, r, height * 0.09, r, 22, lit, 1.5);
    }
  } else {
    for (let i = 0; i < 3; i++) {
      const r = height * rng.range(0.4, 0.62);
      const ox = rng.range(-0.6, 0.6) * height;
      const oz = rng.range(-0.6, 0.6) * height;
      canopy.crown(x + ox, y + r * 0.6, z + oz, r * 0.7, r * 0.6, r * 0.7, 8, shadowed, 1.4);
      canopy.crown(x + ox, y + r * 0.7, z + oz, r, r * 0.8, r, 24, lit);
    }
  }
};

export interface MeadowOptions {
  /** Short tufts growing on the racing surface itself, away from the line. */
  readonly lawnTrack: boolean;
  readonly grass: 'lush' | 'mown' | 'patchy' | 'dune' | 'none';
  readonly clover: number;
  readonly leaves: number;
  readonly pebbles: number;
  readonly crumbs: number;
}

/** Grass, clover, pebbles, fallen leaves and loose marbles. */
export const meadow = (site: Site, root: THREE.Object3D, wind: Wind, options: MeadowOptions): void => {
  const { track, quality, bounds } = site;
  const rng = createRng(track.def.seed * 131 + 7);
  const density = { low: 0.28, medium: 0.62, high: 1 }[quality];
  const g = track.ground;
  const surfaceAtPoint = (x: number, z: number): number => {
    const c = Math.min(g.cols - 1, Math.max(0, Math.round((x - g.originX) / g.cell)));
    const r = Math.min(g.rows - 1, Math.max(0, Math.round((z - g.originZ) / g.cell)));
    return g.surfaces[r * g.cols + c] ?? 0;
  };
  const stand = track.def.stand;
  const podium = track.furniture.find((f) => f.kind === 'podium');
  /** Trodden bare: under the drivers' stand, and before the podium, where the pictures are taken. */
  const trodden = (x: number, z: number): boolean =>
    Math.hypot(x - stand.x, z - stand.z) < 2.6 || (podium !== undefined && Math.hypot(x - podium.x - Math.sin(podium.yaw) * 0.9, z - podium.z - Math.cos(podium.yaw) * 0.9) < 1.7);
  const grassIndex = surfaceIndex('grass');
  const loose = [surfaceIndex('clay'), surfaceIndex('dirt'), surfaceIndex('gravel'), surfaceIndex('sand')];
  const probe = projection();

  /** Visits a jittered grid over the whole ground. */
  const sweep = (spacing: number, visit: (x: number, z: number) => void): void => {
    for (let z = bounds.z0 + spacing; z < bounds.z1; z += spacing)
      for (let x = bounds.x0 + spacing; x < bounds.x1; x += spacing)
        visit(x + rng.range(-0.45, 0.45) * spacing, z + rng.range(-0.45, 0.45) * spacing);
  };
  const shade = (palette: readonly string[]): THREE.Color => new THREE.Color(rng.pick(palette)).multiplyScalar(rng.range(0.8, 1.2));

  if (options.grass !== 'none') {
    const dune = options.grass === 'dune';
    const mown = options.grass === 'mown';
    const palette = dune ? ['#b7a866', '#9c9a5a', '#c9bb80'] : options.grass === 'lush' || mown ? ['#4f7a26', '#5f8c2c', '#436b22', '#7a9335'] : ['#6b7d2e', '#8a8a3c', '#55702a', '#9a8a48'];
    const near: Plant[] = [];
    const far: Plant[] = [];
    // Thick along the edging where the camera sees single blades, thinner further out.
    sweep(dune ? 0.34 : 0.135, (x, z) => {
      const cover = track.coverageAt(x, z);
      if (cover < 1.02 || cover > 3.2 || trodden(x, z)) return;
      if (rng.next() > density) return;
      if (options.grass === 'patchy' && noise2(x * 0.45, z * 0.45, track.def.seed + 40) < 0.08) return;
      if (dune && noise2(x * 0.5, z * 0.5, track.def.seed + 41) < 0.22) return;
      const free = site.clearance(x, z);
      if (free < (dune ? 0.45 : 0.05) || free > 2) return;
      const size = dune ? rng.range(0.13, 0.3) : mown ? rng.range(0.024, 0.042) : rng.range(0.032, 0.078);
      near.push({ x, y: site.height(x, z) - 0.004, z, size, tall: dune ? rng.range(0.9, 1.3) : rng.range(0.85, 1.15), yaw: rng.range(0, 6.3), color: shade(palette) });
    });
    sweep(dune ? 0.9 : 0.46, (x, z) => {
      if (trodden(x, z) || rng.next() > density) return;
      const cover = track.coverageAt(x, z);
      if (cover < 2) return;
      if ((options.grass === 'patchy' || dune) && noise2(x * 0.45, z * 0.45, track.def.seed + 40) < 0.1) return;
      if (cover < 4 && site.clearance(x, z) < 1.8) return;
      const size = dune ? rng.range(0.25, 0.5) : mown ? rng.range(0.03, 0.055) : rng.range(0.06, 0.13);
      far.push({ x, y: site.height(x, z) - 0.006, z, size, tall: rng.range(0.7, 1.1), yaw: rng.range(0, 6.3), color: shade(palette) });
    });
    const material = (): THREE.MeshStandardMaterial => swaying(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.82 }), wind, dune ? 0.2 : 0.13);
    scatter(root, tuft(dune ? 9 : 5, dune ? 0.75 : 0.62, rng), material(), near);
    scatter(root, tuft(7, 0.8, rng), material(), far);
  }

  if (options.lawnTrack) {
    const mown: Plant[] = [];
    sweep(0.19, (x, z) => {
      if (surfaceAtPoint(x, z) !== grassIndex || track.coverageAt(x, z) > 1.02 || rng.next() > density) return;
      track.center.project(x, z, probe);
      // The line the cars take is worn bare.
      if (Math.abs(probe.offset - track.racing.offsetAt(probe.s)) < 0.5) return;
      mown.push({ x, y: site.height(x, z) - 0.003, z, size: rng.range(0.018, 0.03), tall: 1, yaw: rng.range(0, 6.3), color: shade(['#5c8429', '#6d9130', '#8a9440']) });
    });
    scatter(root, tuft(3, 0.8, rng), swaying(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 }), wind, 0.08), mown);
  }

  const patches: Plant[] = [];
  for (let i = 0, tries = 0; i < options.clover * density && tries < options.clover * 30; tries++) {
    const x = rng.range(bounds.x0 + 1, bounds.x1 - 1);
    const z = rng.range(bounds.z0 + 1, bounds.z1 - 1);
    const cover = track.coverageAt(x, z);
    if (cover < 1.1 || cover > 3 || noise2(x * 0.8, z * 0.8, track.def.seed + 60) < 0.25 || trodden(x, z)) continue;
    if (site.clearance(x, z) < 0.06) continue;
    for (let n = 0; n < 7; n++, i++) {
      const px = x + rng.range(-0.12, 0.12);
      const pz = z + rng.range(-0.12, 0.12);
      patches.push({ x: px, y: site.height(px, pz), z: pz, size: rng.range(0.011, 0.018), tall: rng.range(1.2, 2.4), yaw: rng.range(0, 6.3), color: shade(['#3f7a2c', '#54862f', '#4a7f3a']) });
    }
  }
  scatter(root, clover(), swaying(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.75 }), wind, 0.25), patches);

  const stones = (count: number, minSize: number, maxSize: number, onTrack: boolean): Plant[] => {
    const out: Plant[] = [];
    for (let tries = 0; out.length < count * density && tries < count * 25; tries++) {
      const x = rng.range(bounds.x0 + 1, bounds.x1 - 1);
      const z = rng.range(bounds.z0 + 1, bounds.z1 - 1);
      const cover = track.coverageAt(x, z);
      const surface = surfaceAtPoint(x, z);
      if (onTrack) {
        // Marbles gather off line, towards the edging.
        if (cover > 1 || cover < 0.45 || !loose.includes(surface)) continue;
        track.center.project(x, z, probe);
        if (Math.abs(probe.offset - track.racing.offsetAt(probe.s)) < 0.55) continue;
      } else if (cover < 1.08 || cover > 3.4 || trodden(x, z) || site.clearance(x, z) < 0.05) continue;
      const dust = surface === grassIndex ? '#8a8272' : surface === loose[0] ? '#8d4f30' : surface === loose[3] ? '#c2a878' : '#8b7a63';
      const size = rng.range(minSize, maxSize);
      out.push({ x, y: site.height(x, z) + size * 0.25, z, size, tall: rng.range(0.45, 0.8), yaw: rng.range(0, 6.3), color: shade([dust]), tilt: rng.range(-0.4, 0.4) });
    }
    return out;
  };
  const stone = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ roughness: 0.93, flatShading: true });
  scatter(root, new THREE.IcosahedronGeometry(1, 0), stone(), stones(options.pebbles, 0.008, 0.028, false));
  scatter(root, new THREE.TetrahedronGeometry(1, 0), stone(), stones(options.crumbs, 0.005, 0.012, true));

  const fallen: Plant[] = [];
  for (let tries = 0; fallen.length < options.leaves * density && tries < options.leaves * 20; tries++) {
    const x = rng.range(bounds.x0 + 1, bounds.x1 - 1);
    const z = rng.range(bounds.z0 + 1, bounds.z1 - 1);
    if (track.coverageAt(x, z) < 1.08 || trodden(x, z) || noise2(x * 0.3, z * 0.3, track.def.seed + 70) < 0 || site.clearance(x, z) < 0.05) continue;
    fallen.push({ x, y: site.height(x, z) + 0.012, z, size: rng.range(0.022, 0.04), tall: 1, yaw: rng.range(0, 6.3), color: shade(['#a9651f', '#8a4b1c', '#b08a2c', '#6f5a26']), tilt: rng.range(-0.25, 0.25) });
  }
  const leaf = new THREE.BufferGeometry();
  leaf.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 1, 0.55, 0.08, 0, 0, 0, -1, -0.55, 0.08, 0], 3));
  leaf.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  leaf.setIndex([0, 1, 2, 0, 2, 3]);
  scatter(root, leaf, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), fallen);
};
