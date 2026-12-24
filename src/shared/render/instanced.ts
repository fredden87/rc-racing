import * as THREE from 'three';

const depth = new THREE.MeshDepthMaterial();

/**
 * Lets an instanced mesh cast shadows. Without a depth material of its own it would share three's with the plain
 * meshes, and three works out the shader anew at every switch between the two kinds, in every frame.
 * For the same reason never give a plain and an instanced mesh the same material.
 */
export const castInstanced = <M extends THREE.InstancedMesh>(mesh: M): M => {
  mesh.castShadow = true;
  mesh.customDepthMaterial = depth;
  return mesh;
};
