import * as THREE from 'three';
import { clamp01, smoothstep } from '@/shared';
import { castInstanced } from '@/shared/render';

/** Umbrellas that go up when it rains, each when its owner has had enough. */
export interface Umbrellas {
  /** One with its tip at a point, leaning as the direction down its stick says. */
  add(tip: THREE.Vector3, down: THREE.Vector3, scale: number, roll: number): void;
  finish(root: THREE.Object3D): void;
  update(dt: number, rain: number): void;
}

const COLORS = ['#c8372d', '#1f4f8f', '#e0b23a', '#23272d', '#2f7d4f', '#d9d4c7', '#7a2f5e', '#e2622a'] as const;
const PANELS = 8;
/** Seconds it takes to put one up. */
const OPENING = 0.7;
/** How wide and how long a rolled one is, next to an open one. */
const ROLLED = [0.09, 2.7] as const;

/** Eight flat panels in two shades that hang from the tip. */
const canopy = (): THREE.BufferGeometry => {
  const rings = [[0, 0], [0.24, -0.035], [0.42, -0.115], [0.54, -0.215]] as const;
  const at: number[] = [];
  const shade: number[] = [];
  for (let p = 0; p < PANELS; p++) {
    const [a, b] = [(p / PANELS) * Math.PI * 2, ((p + 1) / PANELS) * Math.PI * 2];
    const point = (k: number, angle: number): number[] => {
      const [r, y] = rings[k] ?? [0, 0];
      return [Math.sin(angle) * r, y, Math.cos(angle) * r];
    };
    for (let k = 1; k < rings.length; k++) {
      at.push(...point(k - 1, a), ...point(k, a), ...point(k, b));
      if (k > 1) at.push(...point(k - 1, a), ...point(k, b), ...point(k - 1, b));
    }
    while (shade.length < at.length) shade.push(p % 2 ? 0.72 : 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
  g.computeVertexNormals();
  return g;
};

export const createUmbrellas = (): Umbrellas => {
  const all: { readonly tip: THREE.Vector3; readonly turn: THREE.Quaternion; readonly scale: number; readonly roll: number; open: number }[] = [];
  let mesh: THREE.InstancedMesh | null = null;
  const matrix = new THREE.Matrix4();
  const size = new THREE.Vector3();
  const place = (i: number): void => {
    const u = all[i];
    if (!u || !mesh) return;
    const k = smoothstep(0, 1, u.open);
    const wide = ROLLED[0] + (1 - ROLLED[0]) * k;
    size.set(wide, ROLLED[1] + (1 - ROLLED[1]) * k, wide).multiplyScalar(u.scale);
    mesh.setMatrixAt(i, matrix.compose(u.tip, u.turn, size));
  };
  return {
    add: (tip, down, scale, roll) => {
      const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), down);
      all.push({ tip: tip.clone(), turn: turn.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), roll * 6.28)), scale, roll, open: 0 });
    },
    finish: (root) => {
      if (all.length === 0) return;
      mesh = castInstanced(new THREE.InstancedMesh(canopy(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }), all.length));
      mesh.receiveShadow = true;
      mesh.name = 'umbrellas';
      const color = new THREE.Color();
      all.forEach((u, i) => {
        place(i);
        mesh?.setColorAt(i, color.set(COLORS[Math.floor(u.roll * 97) % COLORS.length] ?? '#23272d'));
      });
      // Open ones are wider: the sphere round them all has to hold those as well.
      mesh.computeBoundingSphere();
      if (mesh.boundingSphere) mesh.boundingSphere.radius += 1;
      root.add(mesh);
    },
    update: (dt, rain) => {
      if (!mesh) return;
      let moved = false;
      for (let i = 0; i < all.length; i++) {
        const u = all[i];
        if (!u) continue;
        const goal = rain > 0.4 + 0.55 * u.roll ? 1 : 0;
        if (u.open === goal) continue;
        u.open = clamp01(u.open + (goal ? dt : -dt) / OPENING);
        place(i);
        moved = true;
      }
      if (moved) mesh.instanceMatrix.needsUpdate = true;
    },
  };
};
