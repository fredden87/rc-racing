import * as THREE from 'three';
import { clamp01, createRng, lerp, smoothstep, wrapAngle } from '@/shared';
import { EDGE_GAP, PIT_WIDTH } from '../clearance';
import type { Shapes, Site } from './kit';
import { Builder, linePoint } from './kit';
import type { Pose } from './people';
import { figure, randomLook } from './people';

/** What a mechanic hands over the wall. */
export type Service = 'fuel' | 'pack';

export interface PitCrew {
  /** What the car in a box is getting right now, or null when nobody works on it. */
  serve(box: number, service: Service | null): void;
  /** Moves on by `dt`; at 0, in a replay that stands still, everybody is where they belong at once. */
  update(dt: number): void;
  /** The poses nobody holds right now are not in the scene, so they are freed here. */
  dispose(): void;
}

/** Seconds from kneeling behind the wall to leaning over it. */
const GET_UP = 0.45;
const POSES = { wait: 'kneel', rise: 'stand', fuel: 'fuel', pack: 'pack' } as const satisfies Record<string, Pose>;

/** One mechanic per pit box, on a knee behind the wall until the car of that box stops. Never in the lane. */
export const createCrew = (site: Site, shapes: Shapes, root: THREE.Object3D): PitCrew => {
  const { pit, center } = site.track;
  const rng = createRng(site.track.def.seed + 1700);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const at = linePoint();
  const mechanics = pit.boxes.map((box) => {
    const wall = center.at(box.s, at).half + EDGE_GAP + PIT_WIDTH + 0.14;
    const wait = site.beside(box.s + 0.55, pit.side * (wall + 0.48));
    if (site.clearance(wait.x, wait.z) <= 0.15) return null;
    const work = site.beside(box.s + 0.1, pit.side * (wall + 0.16));
    const look = randomLook(rng);
    const size = rng.range(0.94, 1);
    const drawn = (pose: Pose): THREE.BufferGeometry => {
      const b = new Builder();
      figure(b, shapes, 0, 0, 0, 0, look, pose, size);
      return b.geometry();
    };
    const poses = { wait: drawn(POSES.wait), rise: drawn(POSES.rise), fuel: drawn(POSES.fuel), pack: drawn(POSES.pack) };
    const mesh = new THREE.Mesh(poses.wait, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    const facing = Math.atan2(-pit.side * wait.tz, pit.side * wait.tx);
    const toCar = Math.atan2(box.x - work.x, box.z - work.z);
    return { wait, work, facing, turn: wrapAngle(toCar - facing), poses, mesh, service: null as Service | null, last: 'fuel' as Service, up: 0 };
  });
  type Mechanic = NonNullable<(typeof mechanics)[number]>;

  const place = (m: Mechanic): void => {
    const t = smoothstep(0, 1, m.up);
    m.mesh.geometry = m.up < 0.2 ? m.poses.wait : m.up < 0.75 ? m.poses.rise : m.poses[m.last];
    m.mesh.position.set(lerp(m.wait.x, m.work.x, t), lerp(m.wait.y, m.work.y, t), lerp(m.wait.z, m.work.z, t));
    m.mesh.rotation.y = m.facing + m.turn * t;
  };
  for (const m of mechanics) if (m) place(m);

  return {
    serve: (box, service) => {
      const m = mechanics[box];
      if (!m) return;
      m.service = service;
      if (service) m.last = service;
    },
    update: (dt) => {
      for (const m of mechanics) {
        if (!m) continue;
        const goal = m.service ? 1 : 0;
        if (m.up === goal) continue;
        const step = dt === 0 ? 1 : dt / GET_UP;
        m.up = clamp01(m.up + (goal ? step : -step));
        place(m);
      }
    },
    dispose: () => {
      for (const m of mechanics) if (m) for (const g of Object.values(m.poses)) g.dispose();
    },
  };
};
