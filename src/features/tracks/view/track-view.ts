import * as THREE from 'three';
import type { Vec3 } from '@/shared';
import { createRng, damp, wrapAngle } from '@/shared';
import type { Stage } from '@/shared/render';
import { disposeTree } from '@/shared/render';
import type { TimeOfDay, Track, VenueStyle } from '../types';
import { createAtlas } from './atlas';
import { Cloth } from './cloth';
import type { Wind } from './cloth';
import { cornerDots, createEdging } from './edging';
import { createCanopy, meadow } from './foliage';
import type { MeadowOptions } from './foliage';
import { createGround } from './ground';
import { Builder, createSets, createShapes, createSite, meshSets } from './kit';
import type { Shapes, Site } from './kit';
import { figure, randomLook } from './people';
import { driversStand, pitLane, startArea } from './race-area';
import { createSky, moodOf } from './sky';
import { facingTrack } from './surroundings';
import { dressVenue, venueTerrain } from './venues';
import type { Kit } from './props';

export interface TrackView {
  update(dt: number, cameraPosition: Readonly<Vec3>): void;
  dispose(): void;
}

const MEADOWS: Record<VenueStyle, MeadowOptions> = {
  claypark: { lawnTrack: false, grass: 'patchy', clover: 700, leaves: 500, pebbles: 2600, crumbs: 2800 },
  hall: { lawnTrack: false, grass: 'none', clover: 0, leaves: 0, pebbles: 0, crumbs: 0 },
  backyard: { lawnTrack: true, grass: 'lush', clover: 1800, leaves: 700, pebbles: 500, crumbs: 0 },
  beach: { lawnTrack: false, grass: 'dune', clover: 0, leaves: 0, pebbles: 3200, crumbs: 3000 },
  floodlit: { lawnTrack: false, grass: 'lush', clover: 700, leaves: 250, pebbles: 900, crumbs: 1400 },
};

/** Turn marshals in orange vests at their posts; the one nearest the action turns to follow it. */
const createMarshals = (site: Site, kit: Kit, shapes: Shapes, root: THREE.Object3D): ((dt: number, eye: Readonly<Vec3>) => void) => {
  const builder = new Builder();
  const rng = createRng(site.track.def.seed + 900);
  figure(builder, shapes, 0, 0, 0, 0, { ...randomLook(rng), vest: '#ff7a1a', cap: '#ff7a1a', pants: '#242831' }, 'stand');
  const posts = site.track.marshals.map((m) => {
    const home = facingTrack(kit, m.x, m.z);
    return { x: m.x, y: site.height(m.x, m.z), z: m.z, home, yaw: home };
  });
  const mesh = new THREE.InstancedMesh(builder.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), posts.length);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const m = new THREE.Matrix4();
  const place = (i: number): void => {
    const p = posts[i];
    if (p) mesh.setMatrixAt(i, m.makeRotationY(p.yaw).setPosition(p.x, p.y, p.z));
  };
  posts.forEach((_, i) => place(i));
  mesh.computeBoundingSphere();
  root.add(mesh);
  return (dt, eye) => {
    let near = -1;
    let best = 8;
    for (let i = 0; i < posts.length; i++) {
      const p = posts[i];
      if (!p) continue;
      const d = Math.hypot(eye.x - p.x, eye.z - p.z);
      if (d < best) {
        best = d;
        near = i;
      }
    }
    let moved = false;
    for (let i = 0; i < posts.length; i++) {
      const p = posts[i];
      if (!p) continue;
      const want = i === near ? Math.atan2(eye.x - p.x, eye.z - p.z) : p.home;
      const turn = wrapAngle(want - p.yaw);
      if (Math.abs(turn) < 0.002) continue;
      p.yaw += turn * damp(3.5, dt);
      place(i);
      moved = true;
    }
    if (moved) mesh.instanceMatrix.needsUpdate = true;
  };
};

interface World {
  update(dt: number, eye: Readonly<Vec3>): void;
  dispose(): void;
}

const buildWorld = (track: Track, time: TimeOfDay, stage: Stage, wind: Wind): World => {
  const root = new THREE.Group();
  stage.scene.add(root);
  const { def } = track;
  const site = createSite(track, time, stage.quality);
  const night = time === 'night';
  const sky = createSky(root, stage, moodOf(def.venue, time), def.venue, night);
  const terrain = venueTerrain(site);
  const ground = createGround(site, root, terrain.pools, terrain.lamp, terrain.horizon);
  createEdging(site, root);

  const sets = createSets();
  const shapes = createShapes();
  const kit: Kit = { site, sets, shapes, cloth: new Cloth(), rng: site.rng };
  const canopy = createCanopy(createRng(def.seed + 77));
  startArea(kit);
  pitLane(kit);
  driversStand(kit);
  cornerDots(site, (x, y, z) => {
    sets.gloss.frame(x, y, z);
    sets.gloss.part(shapes.dot, '#f5b21b', 0, 0.022, 0, 0.055, 0.046, 0.055);
  });
  const venue = dressVenue(kit, canopy, terrain, root);
  const marshals = createMarshals(site, kit, shapes, root);
  meadow(site, root, wind, MEADOWS[def.venue]);
  meshSets(sets, createAtlas(def.name), root);
  canopy.finish(root, wind);
  const cloth = kit.cloth.mesh(wind);
  if (cloth) root.add(cloth);
  for (const shape of Object.values(shapes)) shape.dispose();

  return {
    update: (dt, eye) => {
      sky.follow(eye.x, eye.y, eye.z);
      venue.update(wind.uTime.value);
      marshals(dt, eye);
    },
    dispose: () => {
      venue.dispose();
      ground.dispose();
      disposeTree(root);
    },
  };
};

/** Builds the world around a track, sets light, sky and environment on the stage. */
export const createTrackView = (track: Track, time: TimeOfDay, stage: Stage): TrackView => {
  const wind: Wind = { uTime: { value: 0 } };
  let world = buildWorld(track, time, stage, wind);
  // Ground detail, textures and plant counts depend on the quality tier.
  const unsubscribe = stage.onQuality(() => {
    world.dispose();
    world = buildWorld(track, time, stage, wind);
  });
  return {
    update: (dt, cameraPosition) => {
      wind.uTime.value += dt;
      world.update(dt, cameraPosition);
    },
    dispose: () => {
      unsubscribe();
      world.dispose();
      stage.scene.background = null;
      stage.scene.fog = null;
    },
  };
};
