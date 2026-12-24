import * as THREE from 'three';
import type { Vec3 } from '@/shared';
import { fbm2, noise2 } from '@/shared';
import type { Stage } from '@/shared/render';
import { bakeMaps, disposeTree } from '@/shared/render';
import { SURFACES } from '@/features/surfaces';
import type { TimeOfDay, Track } from '../types';

export interface TrackView {
  update(dt: number, cameraPosition: Readonly<Vec3>): void;
  dispose(): void;
}

/** Builds the world around a track, sets light, sky and environment on the stage. */
export const createTrackView = (track: Track, time: TimeOfDay, stage: Stage): TrackView => {
  const root = new THREE.Group();
  stage.scene.add(root);
  const g = track.ground;
  const low = time === 'dusk' ? 0.32 : 0.62;
  stage.sunDirection.set(0.55, low, 0.45).normalize();
  stage.sun.color.set(time === 'dusk' ? '#ffb27a' : '#fff0dc');
  stage.sun.intensity = 3.4;
  const sky = new THREE.Scene();
  sky.background = new THREE.Color('#9fb7cc');
  const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ color: '#c8d8e6', side: THREE.BackSide }));
  sky.add(dome);
  stage.setEnvironment(sky, 0.7);
  stage.scene.background = new THREE.Color('#b9cbd8');
  stage.scene.fog = new THREE.Fog('#c2cdd2', 25, 90);

  const maps = bakeMaps(512, (u, v, t) => {
    const n = fbm2(u * 8, v * 8, 3, 5, 8);
    const fine = noise2(u * 128, v * 128, 9, 128);
    const l = 0.8 + n * 0.25 + fine * 0.08;
    t.r = t.g = t.b = l;
    t.height = n * 5 + fine * 0.8;
    t.roughness = 0.82 + n * 0.1;
  });
  for (const m of [maps.map, maps.normalMap, maps.roughnessMap]) m.repeat.set(1, 1);
  const step = 2;
  const cols = Math.floor((g.cols - 1) / step) + 1;
  const rows = Math.floor((g.rows - 1) / step) + 1;
  const pos = new Float32Array(cols * rows * 3);
  const uv = new Float32Array(cols * rows * 2);
  const col = new Float32Array(cols * rows * 3);
  const index: number[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const x = g.originX + c * step * g.cell;
      const z = g.originZ + r * step * g.cell;
      pos.set([x, g.heights[r * step * g.cols + c * step] ?? 0, z], i * 3);
      uv.set([x * 0.8, z * 0.8], i * 2);
      const s = SURFACES[g.surfaces[r * step * g.cols + c * step] ?? 0];
      const d = s?.dust ?? [0.3, 0.3, 0.3];
      col.set(d, i * 3);
      if (r > 0 && c > 0) index.push(i - cols - 1, i - 1, i - cols, i - cols, i - 1, i);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ ...maps, vertexColors: true }));
  ground.receiveShadow = true;
  root.add(ground);

  const walls = track.barriers.all.filter((b) => b.top < 10);
  const pipe = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.04, 0.04, 1, 10),
    new THREE.MeshStandardMaterial({ color: '#1d1f22', roughness: 0.55 }),
    walls.length,
  );
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  walls.forEach((b, i) => {
    const a = new THREE.Vector3(b.ax, g.heightAt(b.ax, b.az) + 0.035, b.az);
    const e = new THREE.Vector3(b.bx, g.heightAt(b.bx, b.bz) + 0.035, b.bz);
    const d = e.clone().sub(a);
    const len = d.length();
    q.setFromUnitVectors(up, d.divideScalar(len));
    pipe.setMatrixAt(i, m.compose(a.add(e).multiplyScalar(0.5), q, new THREE.Vector3(1, len * 1.04, 1)));
  });
  pipe.castShadow = true;
  pipe.receiveShadow = true;
  root.add(pipe);
  return { update: () => undefined, dispose: () => disposeTree(root) };
};
