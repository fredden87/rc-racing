import * as THREE from 'three';
import type { Vec3 } from '@/shared';
import { createRng, damp, wrapAngle } from '@/shared';
import type { Stage } from '@/shared/render';
import { castInstanced, disposeTree } from '@/shared/render';
import { snows, trackById } from '../catalog';
import { podiumOf } from '../furniture';
import { createMarshalRun } from '../marshal-run';
import type { Weather } from '@/features/surfaces';
import { baseOf } from '../mirror';
import type { TimeOfDay, Track, VenueStyle } from '../types';
import { createAtlas } from './atlas';
import { Cloth } from './cloth';
import type { Wind } from './cloth';
import type { Service } from './crew';
import { createCrew } from './crew';
import { cornerDots, createEdging } from './edging';
import { createCanopy, meadow } from './foliage';
import type { MeadowOptions } from './foliage';
import { createGround } from './ground';
import { createSets, createShapes, dropShapes, createSite, meshSets } from './kit';
import type { Shapes, Site } from './kit';
import { frameOf, marshalPoses } from './marshal';
import { driversStand, pitLane, startArea } from './race-area';
import { rainfall } from './rainfall';
import { createSky, heatOf } from './sky';
import { SHOWER_FLAKES, snowfall } from './snowfall';
import { facingTrack } from './surroundings';
import { dressVenue, venueTerrain } from './venues';
import type { Kit } from './props';
import { createSpectators } from './spectators';
import { podium } from './props';
import type { Winner } from './winners';
import { createWinners } from './winners';

/**
 * Sends the marshal of a post to a car that will be back on the track in `seconds`. `car` is followed as it moves.
 * `passed` starts in the middle: the call came that long ago, for a car that lay at `from`.
 */
export type CallMarshal = (post: number, car: Readonly<Vec3>, seconds: number, passed?: { readonly seconds: number; readonly from: Readonly<Vec3> }) => void;

export interface TrackView {
  /** Sends the marshal of a post to a car, whose position is followed until it is set down after `seconds`. */
  readonly callMarshal: CallMarshal;
  /** Every marshal back at the post at once, for jumps in a replay. */
  recallMarshals(): void;
  /** What the mechanic of a pit box hands to its car right now, null for nothing. */
  serve(box: number, service: Service | null): void;
  /** Puts people on the podium, winner first. Nobody sends them home. */
  crown(winners: readonly Winner[], champion?: boolean): void;
  /** The onlookers get up and cheer, the more and the longer the stronger, 0..1. */
  cheer(strength: number): void;
  /** `raced` is the race clock: at dusk the light goes with it. `wetness` is the water on the track, `rain` how hard it comes down. */
  update(dt: number, cameraPosition: Readonly<Vec3>, raced: number, wetness: number, rain: number): void;
  dispose(): void;
}

const MEADOWS: Record<VenueStyle, MeadowOptions> = {
  claypark: { lawnTrack: false, grass: 'patchy', clover: 700, leaves: 500, pebbles: 2600, crumbs: 2800 },
  hall: { lawnTrack: false, grass: 'none', clover: 0, leaves: 0, pebbles: 0, crumbs: 0 },
  arena: { lawnTrack: false, grass: 'none', clover: 0, leaves: 0, pebbles: 900, crumbs: 3400 },
  backyard: { lawnTrack: true, grass: 'lush', clover: 1800, leaves: 700, pebbles: 500, crumbs: 0 },
  beach: { lawnTrack: false, grass: 'dune', clover: 0, leaves: 0, pebbles: 3200, crumbs: 3000 },
  winter: { lawnTrack: false, grass: 'none', clover: 0, leaves: 0, pebbles: 0, crumbs: 0 },
  harbour: { lawnTrack: false, grass: 'none', clover: 0, leaves: 60, pebbles: 500, crumbs: 0 },
  rooftop: { lawnTrack: false, grass: 'none', clover: 0, leaves: 40, pebbles: 300, crumbs: 0 },
  pitch: { lawnTrack: false, grass: 'mown', clover: 500, leaves: 160, pebbles: 120, crumbs: 0 },
  floodlit: { lawnTrack: false, grass: 'lush', clover: 700, leaves: 250, pebbles: 900, crumbs: 1400 },
};

interface Marshals {
  readonly call: CallMarshal;
  recall(): void;
  update(dt: number, eye: Readonly<Vec3>): void;
  /** The poses nobody holds right now are not in the scene, so they are freed here. */
  dispose(): void;
}

/** How many different people there are among the marshals. */
const MARSHALS = 3;
/** Step used to work out where a marshal called some time ago has got to. */
const CATCH_UP = 1 / 30;
/** A marshal on the run this close to the camera would be nothing but a pair of legs across the picture, metres. */
const IN_THE_WAY = 0.85;
const NOWHERE = new THREE.Vector3(0, 0, 0);

/**
 * Turn marshals in orange vests at their posts; the one nearest the action turns to follow it. One who
 * is called leaves the post, runs to the car and comes back.
 */
const createMarshals = (site: Site, kit: Kit, shapes: Shapes, root: THREE.Object3D): Marshals => {
  const people = Array.from({ length: Math.min(MARSHALS, site.track.marshals.length) }, (_, i) => marshalPoses(shapes, site.track.def.seed + 900 + i * 13));
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const posts = site.track.marshals.map((m, i) => {
    const who = people[i % people.length] as (typeof people)[number];
    const home = facingTrack(kit, m.x, m.z);
    return { who, x: m.x, y: site.height(m.x, m.z), z: m.z, home, yaw: home, run: createMarshalRun(m.x, m.z), car: null as Readonly<Vec3> | null, runner: new THREE.Mesh(who.standing, material) };
  });
  for (const p of posts) {
    p.runner.castShadow = true;
    p.runner.receiveShadow = true;
    p.runner.visible = false;
    root.add(p.runner);
  }
  const still = material.clone();
  const meshes = people.map((who, k) => castInstanced(new THREE.InstancedMesh(who.standing, still, posts.filter((_, i) => i % people.length === k).length)));
  const m = new THREE.Matrix4();
  const place = (i: number): void => {
    const p = posts[i];
    if (!p) return;
    m.makeRotationY(p.yaw).setPosition(p.x, p.y, p.z);
    // Away from the post: the runner is drawn on its own.
    if (p.car) m.scale(NOWHERE);
    const mesh = meshes[i % people.length];
    mesh?.setMatrixAt(Math.floor(i / people.length), m);
    if (mesh) mesh.instanceMatrix.needsUpdate = true;
  };
  posts.forEach((_, i) => place(i));
  for (const mesh of meshes) {
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    root.add(mesh);
  }

  const backAtPost = (i: number): void => {
    const p = posts[i];
    if (!p?.car) return;
    p.car = null;
    p.runner.visible = false;
    place(i);
  };
  const follow = (i: number, dt: number): void => {
    const p = posts[i];
    if (!p?.car) return;
    p.run.update(dt, p.car.x, p.car.z);
    const { x, z, yaw, pose, phase } = p.run;
    if (yaw === null) {
      backAtPost(i);
      return;
    }
    p.yaw += wrapAngle(yaw - p.yaw) * damp(12, dt);
    p.runner.geometry = pose === 'run' ? frameOf(p.who.running, phase) : pose === 'kneel' ? p.who.kneeling : p.who.standing;
    p.runner.position.set(x, site.height(x, z), z);
    p.runner.rotation.y = p.yaw;
  };
  const call: CallMarshal = (post, car, seconds, passed) => {
    const p = posts[post];
    if (!p) return;
    p.car = car;
    p.runner.visible = true;
    p.run.call(seconds);
    if (passed) for (let t = CATCH_UP; t <= passed.seconds; t += CATCH_UP) p.run.update(CATCH_UP, passed.from.x, passed.from.z);
    follow(post, 0);
    place(post);
  };

  const update = (dt: number, eye: Readonly<Vec3>): void => {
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
    for (let i = 0; i < posts.length; i++) {
      const p = posts[i];
      if (!p) continue;
      if (p.car) {
        follow(i, dt);
        if (p.car) p.runner.visible = Math.hypot(eye.x - p.runner.position.x, eye.z - p.runner.position.z) > IN_THE_WAY;
        continue;
      }
      const want = i === near ? Math.atan2(eye.x - p.x, eye.z - p.z) : p.home;
      const turn = wrapAngle(want - p.yaw);
      if (Math.abs(turn) < 0.002) continue;
      p.yaw += turn * damp(3.5, dt);
      place(i);
    }
  };
  const dispose = (): void => {
    // Runners share these, whichever they show now.
    for (const { standing, kneeling, running } of people) for (const g of [standing, kneeling, ...running]) g.dispose();
  };
  const recall = (): void => {
    posts.forEach((p, i) => {
      p.run.recall();
      backAtPost(i);
    });
  };
  return { call, recall, update, dispose };
};

interface World {
  readonly callMarshal: Marshals['call'];
  readonly recallMarshals: Marshals['recall'];
  serve(box: number, service: Service | null): void;
  crown(winners: readonly Winner[], champion?: boolean): void;
  /** The onlookers get up and cheer, the more and the longer the stronger, 0..1. */
  cheer(strength: number): void;
  update(dt: number, eye: Readonly<Vec3>, raced: number, wetness: number, rain: number): void;
  dispose(): void;
}

const buildWorld = (track: Track, time: TimeOfDay, weather: Weather, stage: Stage, wind: Wind): World => {
  const root = new THREE.Group();
  stage.scene.add(root);
  const { def } = track;
  const site = createSite(track, time, stage.quality);
  const sky = createSky(root, stage, def.venue, time, weather);
  const shower = weather === 'shower';
  const cold = snows(def);
  const drops = shower && !cold ? rainfall(root) : null;
  const flakes = shower && cold ? snowfall(root, SHOWER_FLAKES, time === 'dusk' || time === 'night' ? '#efe9ee' : '#ffffff', 0) : null;
  stage.setHeat(weather !== 'dry' ? 0 : heatOf(def.venue, time));
  const terrain = venueTerrain(site);
  const ground = createGround(site, root, terrain.pools, terrain.lamp, terrain.horizon, weather);
  createEdging(site, root);

  const sets = createSets();
  const shapes = createShapes(1, track.def.venue === 'winter');
  const kit: Kit = { site, sets, shapes, cloth: new Cloth(), spectators: createSpectators(shapes, shower && !cold, def.venue !== 'arena'), rng: site.rng };
  const canopy = createCanopy(createRng(def.seed + 77), def.venue === 'winter' ? 'needles' : 'broad');
  startArea(kit);
  pitLane(kit);
  driversStand(kit);
  const steps = podiumOf(track);
  if (steps) podium(kit, steps.x, site.height(steps.x, steps.z), steps.z, steps.yaw);
  cornerDots(site, (x, y, z) => {
    sets.gloss.frame(x, y, z);
    sets.gloss.part(shapes.dot, '#f5b21b', 0, 0.022, 0, 0.055, 0.046, 0.055);
  });
  const venue = dressVenue(kit, canopy, terrain, root);
  const marshals = createMarshals(site, kit, shapes, root);
  const crew = createCrew(site, shapes, root);
  meadow(site, root, wind, MEADOWS[def.venue]);
  const bury = meshSets(sets, createAtlas(trackById(baseOf(def.id)).name), root, shower && cold);
  kit.spectators.finish(root);
  canopy.finish(root, wind);
  const cloth = kit.cloth.mesh(wind);
  if (cloth) root.add(cloth);
  const winners = createWinners(steps, root, shapes.cold);
  dropShapes(shapes);

  return {
    callMarshal: marshals.call,
    recallMarshals: marshals.recall,
    serve: crew.serve,
    crown: winners.crown,
    cheer: kit.spectators.cheer,
    update: (dt, eye, raced, wetness, rain) => {
      sky.follow(eye.x, eye.y, eye.z);
      sky.advance(raced, wetness, rain);
      drops?.update(wind.uTime.value, rain, sky.haze);
      flakes?.update(wind.uTime.value, rain);
      ground.soak(wetness);
      bury(wetness);
      ground.rain(rain, wind.uTime.value);
      venue.update(wind.uTime.value);
      marshals.update(dt, eye);
      crew.update(dt);
      winners.update(dt);
      kit.spectators.update(dt, rain);
    },
    dispose: () => {
      marshals.dispose();
      crew.dispose();
      winners.dispose();
      venue.dispose();
      ground.dispose();
      drops?.dispose();
      flakes?.dispose();
      disposeTree(root);
    },
  };
};

/** Builds the world around a track, sets light, sky and environment on the stage. */
export const createTrackView = (track: Track, time: TimeOfDay, weather: Weather, stage: Stage): TrackView => {
  const wind: Wind = { uTime: { value: 0 } };
  let world = buildWorld(track, time, weather, stage, wind);
  // Ground detail, textures and plant counts depend on the quality tier.
  const unsubscribe = stage.onQuality(() => {
    world.dispose();
    world = buildWorld(track, time, weather, stage, wind);
  });
  return {
    callMarshal: (post, car, seconds, passed) => world.callMarshal(post, car, seconds, passed),
    recallMarshals: () => world.recallMarshals(),
    serve: (box, service) => world.serve(box, service),
    crown: (winners, champion) => world.crown(winners, champion),
    cheer: (strength) => world.cheer(strength),
    update: (dt, cameraPosition, raced, wetness, rain) => {
      wind.uTime.value += dt;
      world.update(dt, cameraPosition, raced, wetness, rain);
    },
    dispose: () => {
      unsubscribe();
      world.dispose();
      stage.scene.background = null;
      stage.scene.fog = null;
    },
  };
};
