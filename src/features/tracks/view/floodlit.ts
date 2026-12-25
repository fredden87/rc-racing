import * as THREE from 'three';
import { bannerRect, sign } from './atlas';
import type { Canopy } from './foliage';
import type { Site } from './kit';
import { outside } from './outskirts';
import type { Terrain, VenueLife } from './outskirts';
import { BRIGHT, flag } from './props';
import type { Kit } from './props';
import { crowd, dressing, facingTrack, loose, paddock, postAndRail, spots, treeLine } from './surroundings';

/** Six masts, each with the middle of the pool it throws. Those on the near side stand behind the drivers. */
export const mastSpots = (site: Site): { x: number; z: number; aimZ: number }[] => {
  const { core, track } = site;
  const { stand } = track.def;
  const out: { x: number; z: number; aimZ: number }[] = [];
  const w = core.x1 - core.x0;
  for (const near of [true, false])
    for (const t of [0.02, 0.5, 0.98]) {
      let x = core.x0 + w * t + (t < 0.5 ? -1.5 : t > 0.5 ? 1.5 : 0);
      // Drivers never have a lamp right in front of their eyes, or a mast through their stand.
      if (near && Math.abs(x - stand.x) < 6) x = stand.x + 6.5;
      out.push(near ? { x, z: Math.min(core.z0 - 4.6, stand.z - 2.4), aimZ: core.z0 + 3 } : { x, z: core.z1 + 4.2, aimZ: core.z1 - 3 });
    }
  return out;
};

const BEAM_VERTEX = /* glsl */ `
varying float vAlong;
varying vec3 vNormalView;
varying vec3 vEye;
void main() {
  vAlong = position.y + 0.5;
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  vEye = -view.xyz;
  vNormalView = normalMatrix * normal;
  gl_Position = projectionMatrix * view;
}`;

const BEAM_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
varying float vAlong;
varying vec3 vNormalView;
varying vec3 vEye;
void main() {
  float facing = abs(dot(normalize(vNormalView), normalize(vEye)));
  float a = pow(facing, 2.5) * vAlong * vAlong * 0.16;
  gl_FragColor = vec4(uColor * a, a);
}`;

/** The allotments under six masts, with haze in the light. */
export const floodlit = (kit: Kit, canopy: Canopy, terrain: Terrain, root: THREE.Object3D): VenueLife => {
  const { site, sets, shapes, rng, cloth } = kit;
  const night = site.time === 'night';
  const rect = site.track.venue;
  const ground = (x: number, z: number): number => outside(site, terrain, x, z);
  const centre = new THREE.Vector3((site.core.x0 + site.core.x1) / 2, 0, (site.core.z0 + site.core.z1) / 2);
  const beam = new THREE.ShaderMaterial({
    vertexShader: BEAM_VERTEX,
    fragmentShader: BEAM_FRAGMENT,
    uniforms: { uColor: new THREE.Uniform(new THREE.Color('#aac4ff').multiplyScalar(night ? 1 : 0.35)) },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const cone = new THREE.ConeGeometry(1, 1, 20, 1, true);
  const down = new THREE.Vector3();
  const height = 9;
  mastSpots(site).forEach((mast, i) => {
    const y = ground(mast.x, mast.z);
    const yaw = Math.atan2(centre.x - mast.x, centre.z - mast.z);
    sets.shell.frame(mast.x, y, mast.z, yaw);
    sets.shell.link(shapes.taper, '#787e87', 0, 0, 0, 0, height, 0, 0.11);
    sets.shell.part(shapes.box, '#4b5058', 0, height + 0.05, 0.05, 1.5, 0.08, 0.08);
    for (const x of [-0.55, 0, 0.55]) {
      sets.shell.part(shapes.box, '#30343b', x, height + 0.22, 0.08, 0.42, 0.34, 0.2, 0.55);
      sets.glow.frame(mast.x, y, mast.z, yaw);
      sets.glow.part(shapes.box, new THREE.Color('#eef4ff').multiplyScalar(night ? 7 : 1.6), x, height + 0.17, 0.19, 0.34, 0.26, 0.015, 0.55);
    }
    // Haze lit up under the lamps.
    const head = new THREE.Vector3(mast.x, y + height, mast.z);
    const aim = new THREE.Vector3(mast.x, 0, mast.aimZ);
    down.subVectors(aim, head);
    const length = down.length();
    const light = new THREE.Mesh(cone, beam);
    light.scale.set(3.6, length, 3.6);
    light.position.copy(head).add(aim).multiplyScalar(0.5);
    light.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), down.normalize());
    light.renderOrder = 2;
    root.add(light);
    // Four real lamps on the corner masts model the cars; the rest is baked into the ground.
    if (night && i % 3 !== 1) {
      const lamp = new THREE.PointLight('#dbe7ff', 95, 34, 1.8);
      lamp.position.set(mast.x + Math.sin(yaw) * 0.5, y + height - 0.2, mast.z + Math.cos(yaw) * 0.5);
      root.add(lamp);
    }
  });
  const taken: [number, number, number][] = mastSpots(site).map((m) => [m.x, m.z, 0.5]);
  // The clubhouse: a site cabin with lit windows.
  for (const [x, z] of spots(kit, rect, 1, 2.8, taken, 2.75, true)) {
    const y = site.height(x, z);
    const yaw = Math.round(facingTrack(kit, x, z) / (Math.PI / 2)) * (Math.PI / 2);
    sets.shell.frame(x, y, z, yaw);
    sets.shell.part(shapes.box, '#2f5268', 0, 1.3, -0.3, 4.8, 2.6, 2.2);
    sets.shell.part(shapes.box, '#1c2630', 0, 2.66, -0.3, 5, 0.12, 2.4);
    sets.glow.frame(x, y, z, yaw);
    for (const wx of [-1.5, 0.1]) sets.glow.part(shapes.box, new THREE.Color('#ffcf85').multiplyScalar(night ? 2.2 : 0.9), wx, 1.5, 0.82, 1.15, 0.8, 0.02);
    sets.shell.part(shapes.box, '#1b2127', 1.6, 1.05, 0.81, 0.85, 2.1, 0.05);
    sign(sets.signs, bannerRect('venue'), x + Math.sin(yaw) * 0.85, y + 2.3, z + Math.cos(yaw) * 0.85, Math.sin(yaw), Math.cos(yaw), 2.6, 0.45);
  }
  // Strings of bulbs behind the stand.
  const stand = site.track.def.stand;
  const bulbs = new THREE.Color('#ffd695').multiplyScalar(night ? 4.5 : 1.4);
  const poleZ = stand.z - 2.9;
  for (let i = 0; i < 4; i++) {
    const ax = stand.x - 9 + i * 4.5;
    const ay = ground(ax, poleZ);
    sets.metal.frame();
    sets.metal.link(shapes.rod, '#55585f', ax, ay, poleZ, ax, ay + 2.9, poleZ, 0.03);
    if (i === 3) {
      cloth.bunting(BRIGHT, [stand.x - 9, ground(stand.x - 9, poleZ) + 2.55, poleZ], [ax, ay + 2.55, poleZ], 0.3);
      break;
    }
    sets.glow.frame();
    for (let k = 1; k < 12; k++) {
      const t = k / 12;
      sets.glow.part(shapes.bead, bulbs, ax + 4.5 * t, ay + 2.87 - 0.35 * 4 * t * (1 - t), poleZ, 0.028, 0.038, 0.028);
    }
  }
  // Windows of the houses across the allotments.
  for (let i = 0; i < 70; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = rng.range(38, 62);
    const x = centre.x + Math.cos(a) * r;
    const z = centre.z + Math.sin(a) * r;
    const y = ground(x, z);
    const towards = Math.atan2(centre.x - x, centre.z - z);
    sets.shell.frame(x, y, z, towards);
    if (i % 3 === 0) sets.shell.part(shapes.box, '#141722', 0, 1.8, 0, 4, 3.6, 3);
    sets.glow.frame(x, y, z, towards);
    sets.glow.part(shapes.box, new THREE.Color(rng.pick(['#ffcb7a', '#ffe0a8', '#bcd4ff'])).multiplyScalar(night ? 1.7 : 0.5), rng.range(-1.4, 1.4), rng.range(0.9, 3.4), 1.55, 0.4, 0.5, 0.02);
  }
  paddock(kit);
  loose(kit);
  crowd(kit, rect, 11, taken);
  dressing(kit, rect, true);
  postAndRail(kit, rect, '#6c6f75');
  for (const [x, z] of spots(kit, rect, 6, 0.5, taken)) flag(kit, x, site.height(x, z), z, rng.pick(BRIGHT));
  treeLine(kit, canopy, rect, 30, '#6f8457', ground, () => true);
  return {
    update: () => undefined,
    dispose: () => {
      cone.dispose();
      beam.dispose();
    },
  };
};
