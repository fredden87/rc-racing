import type * as THREE from 'three';

const isTexture = (v: unknown): v is THREE.Texture =>
  typeof v === 'object' && v !== null && 'isTexture' in v && v.isTexture === true;

/** Removes an object from its parent and frees every geometry, material and texture below it. */
export const disposeTree = (root: THREE.Object3D): void => {
  root.removeFromParent();
  const seen = new Set<THREE.Material>();
  root.traverse((o) => {
    const m = o as Partial<THREE.Mesh>;
    m.geometry?.dispose();
    const list = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
    for (const mat of list) seen.add(mat);
    if ('isInstancedMesh' in o) (o as THREE.InstancedMesh).dispose();
  });
  for (const mat of seen) {
    for (const v of Object.values(mat)) if (isTexture(v)) v.dispose();
    mat.dispose();
  }
};
