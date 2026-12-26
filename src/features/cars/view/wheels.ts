import * as THREE from 'three';
import { lerp } from '@/shared';
import type { TireId } from '@/features/surfaces';
import type { BodyStyle } from '../types';
import { at, Mesher, stud } from './geometry';

/** Wheels are built around the x axis with the outer face towards +x. */

export interface RimLook {
  readonly radius: number;
  readonly color: string;
  readonly spokes: number;
  /** 0 = a dished disc instead of spokes. */
  readonly twin: boolean;
  /** Screwed-on tyre retaining ring. */
  readonly beadlock: boolean;
}

/** Rim size as a share of the tyre radius, colour and pattern. */
export const rimLook = (style: BodyStyle, radius: number): RimLook => {
  switch (style) {
    case 'buggy2':
      return { radius: radius * 0.66, color: '#ece8dc', spokes: 0, twin: false, beadlock: false };
    case 'buggy4':
      return { radius: radius * 0.66, color: '#efc22a', spokes: 0, twin: false, beadlock: false };
    case 'truggy':
      return { radius: radius * 0.64, color: '#e8e4da', spokes: 6, twin: false, beadlock: false };
    case 'monster':
      return { radius: radius * 0.56, color: '#c3c9ce', spokes: 8, twin: false, beadlock: true };
    case 'shortcourse':
      return { radius: radius * 0.66, color: '#24272b', spokes: 0, twin: false, beadlock: true };
    case 'touring':
      return { radius: radius * 0.77, color: '#e9ebee', spokes: 5, twin: true, beadlock: false };
    case 'crawler':
      return { radius: radius * 0.52, color: '#8d9298', spokes: 6, twin: false, beadlock: true };
    case 'drift':
      return { radius: radius * 0.8, color: '#c79a45', spokes: 6, twin: false, beadlock: false };
    case 'rally':
      return { radius: radius * 0.68, color: '#f0eee6', spokes: 8, twin: false, beadlock: false };
    case 'formula':
      return { radius: radius * 0.6, color: '#c9ced3', spokes: 7, twin: false, beadlock: false };
  }
};

/** A surface of revolution about x from [radius, x] pairs. x ascending faces outwards from the axis. */
const turned = (points: readonly (readonly [number, number])[], segments: number): THREE.BufferGeometry => {
  const g = new THREE.LatheGeometry(
    points.map(([r, x]) => new THREE.Vector2(r, x)),
    segments,
  );
  g.rotateZ(-Math.PI / 2);
  return g;
};

const alongX = (radius: number, length: number, sides: number): THREE.BufferGeometry => {
  const g = new THREE.CylinderGeometry(radius, radius, length, sides);
  g.rotateZ(-Math.PI / 2);
  return g;
};

/** Carcass and tread. The tips of the tread reach exactly `radius`. */
export const tyreGeometry = (kind: TireId, radius: number, width: number, rim: number, fine: boolean): THREE.BufferGeometry => {
  const depth = kind === 'pin' ? radius * 0.065 : kind === 'block' ? radius * 0.11 : 0;
  const rc = radius - depth;
  const w = width;
  const m = new Mesher();
  const side = lerp(rim, rc, 0.55);
  m.add(
    turned(
      [
        [rim * 0.97, -0.43 * w],
        [rim * 1.1, -0.5 * w],
        [side, -0.54 * w],
        [rc * 0.945, -0.5 * w],
        [rc * 0.99, -0.41 * w],
        [rc, -0.2 * w],
        [rc, 0.2 * w],
        [rc * 0.99, 0.41 * w],
        [rc * 0.945, 0.5 * w],
        [side, 0.54 * w],
        [rim * 1.1, 0.5 * w],
        [rim * 0.97, 0.43 * w],
      ],
      fine ? 30 : 18,
    ),
  );
  const basis = new THREE.Matrix4();
  const spin = new THREE.Matrix4();
  const radial = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const axial = new THREE.Vector3(1, 0, 0);
  const rows = kind === 'pin' ? (fine ? 6 : 4) : kind === 'block' ? (fine ? 4 : 3) : 0;
  if (rows === 0) {
    // Sidewall rings and a wear marker keep a slick from looking like a tube.
    for (const x of [-0.545 * w, 0.545 * w]) {
      const ring = new THREE.TorusGeometry(side, radius * 0.012, 4, fine ? 30 : 18);
      ring.rotateY(Math.PI / 2);
      m.add(ring, '#8a8d90', at(x, 0, 0));
    }
    return m.build();
  }
  const perRow = kind === 'pin' ? (fine ? 28 : 16) : fine ? 14 : 10;
  const pitch = (Math.PI * 2 * radius) / perRow;
  const tooth =
    kind === 'pin' ? stud(w * 0.085, depth + 0.0004, pitch * 0.42, 0.62) : stud(w * (fine ? 0.2 : 0.26), depth + 0.0004, pitch * 0.56, 0.78);
  for (let row = 0; row < rows; row++) {
    const x = lerp(-0.39, 0.39, row / (rows - 1)) * w;
    const surface = rc * (Math.abs(x) > 0.3 * w ? 0.992 : 1) - 0.0004;
    for (let i = 0; i < perRow; i++) {
      const theta = ((i + (row % 2) * 0.5) / perRow) * Math.PI * 2;
      radial.set(0, Math.cos(theta), Math.sin(theta));
      tangent.set(0, -Math.sin(theta), Math.cos(theta));
      basis.makeBasis(axial, radial, tangent).setPosition(x, radial.y * surface, radial.z * surface);
      // Blocks are set in a chevron.
      if (kind === 'block') basis.multiply(spin.makeRotationY(x > 0 ? 0.42 : -0.42));
      m.add(tooth, '#e8e8e8', basis);
    }
  }
  return m.build();
};

/** The plastic wheel itself. */
export const rimGeometry = (look: RimLook, width: number, fine: boolean): THREE.BufferGeometry => {
  const m = new Mesher();
  const r = look.radius;
  const w = width;
  const seg = fine ? 24 : 14;
  const c = look.color;
  m.add(turned([[r * 0.97, -0.45 * w], [r * 0.985, 0.43 * w]], seg), c);
  m.add(turned([[r * 1.07, 0.43 * w], [r * 1.07, 0.52 * w], [r * 0.88, 0.52 * w], [r * 0.85, 0.4 * w]], seg), c);
  m.add(turned([[r * 0.85, -0.4 * w], [r * 0.9, -0.5 * w], [r * 1.07, -0.5 * w], [r * 1.07, -0.43 * w]], seg), c);
  if (look.spokes === 0) {
    m.add(turned([[r * 0.86, 0.41 * w], [r * 0.72, 0.24 * w], [r * 0.42, 0.2 * w], [r * 0.25, 0.3 * w], [0.0004, 0.3 * w]], seg), c);
    const holes = 6;
    for (let i = 0; i < holes; i++) {
      const a = (i / holes) * Math.PI * 2;
      m.add(alongX(r * 0.12, 0.0016, 8), '#141517', at(0.225 * w, Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55));
    }
  } else {
    // Dark inside of the barrel behind the spokes.
    m.add(turned([[r * 0.97, 0.0], [0.0004, 0.0]], seg), '#17181b');
    m.add(alongX(r * 0.24, w * 0.34, 10), c, at(w * 0.17, 0, 0));
    for (let i = 0; i < look.spokes; i++) {
      const a = (i / look.spokes) * Math.PI * 2;
      for (const off of look.twin ? [-0.13, 0.13] : [0]) {
        const g = new THREE.BoxGeometry(w * 0.09, r * 0.74, r * (look.twin ? 0.09 : look.spokes > 6 ? 0.15 : 0.19));
        g.translate(0, r * 0.52, 0);
        m.add(g, c, at(w * 0.34, 0, 0, a + off));
      }
    }
  }
  return m.build();
};

/** The metal on the outer face: wheel nut, axle end and beadlock screws. */
export const nutGeometry = (look: RimLook, width: number, color: string): THREE.BufferGeometry => {
  const m = new Mesher();
  const r = look.radius;
  const w = width;
  m.add(alongX(r * 0.2, w * 0.12 + 0.0012, 6), color, at(w * 0.37, 0, 0));
  m.add(alongX(r * 0.075, w * 0.2 + 0.001, 8), '#c9cdd1', at(w * 0.44, 0, 0));
  if (look.beadlock) {
    const screws = 10;
    for (let i = 0; i < screws; i++) {
      const a = (i / screws) * Math.PI * 2;
      m.add(alongX(r * 0.04, 0.0014, 6), '#d9dde0', at(w * 0.525, Math.cos(a) * r * 0.975, Math.sin(a) * r * 0.975));
    }
  }
  return m.build();
};

/** The upright that carries the axle, on the inner side. Symmetric along z, so it mirrors by turning. */
export const hubGeometry = (radius: number, width: number): THREE.BufferGeometry => {
  const m = new Mesher();
  const x = -width / 2 - 0.004;
  m.add(new THREE.BoxGeometry(0.008, radius * 0.56, radius * 0.34), '#1d2024', at(x, 0, 0));
  for (const y of [-0.34, 0.36]) m.add(new THREE.BoxGeometry(0.011, radius * 0.14, radius * 0.24), '#1d2024', at(x - 0.001, radius * y, 0));
  m.add(alongX(radius * 0.11, width * 0.66, 8), '#8b9096', at(-width * 0.2, 0, 0));
  m.add(alongX(radius * 0.3, 0.0022, 12), '#7c8288', at(-width / 2 + 0.002, 0, 0));
  return m.build();
};

/** A plain drum for cars seen from far away. */
export const farWheelGeometry = (radius: number, width: number, rimColor: string): THREE.BufferGeometry => {
  const m = new Mesher();
  m.add(alongX(radius, width, 10), '#18191b');
  m.add(alongX(radius * 0.6, width * 1.04, 10), rimColor);
  return m.build();
};
