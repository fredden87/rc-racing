import * as THREE from 'three';
import { sign, bannerRect } from './atlas';
import { mastSpots } from './floodlit';
import type { Canopy } from './foliage';
import { Builder } from './kit';
import type { Shapes, Site } from './kit';
import { outside } from './outskirts';
import type { Terrain, VenueLife } from './outskirts';
import { randomLook } from './people';
import { BRIGHT, sponsor } from './props';
import type { Kit } from './props';
import { crowd, dressing, loose, occupied, paddock, postAndRail, spots, treeLine } from './surroundings';

/** The lamps round the oval: tall poles that the club shares with the fair. */
export const fairLamps = mastSpots;
const POLE = 7;

const CREAM = '#efe6d2';
const CANVAS = ['#c8352c', '#2d6fb0', '#e8a13a', '#2f8f5b'] as const;
/** How bright bulbs are at each hour. */
const BULBS = { night: 4.6, dusk: 3.4, morning: 0.9, noon: 0.8 } as const;

const bulb = (color: string, bright: number): THREE.Color => new THREE.Color(color).multiplyScalar(bright);

/** The big wheel: radius of the ring its cabins hang on, how high its middle stands, how many there are, and how fast it turns, rad/s. */
const WHEEL = { radius: 9.2, hub: 11.2, cabins: 16, speed: 0.085 } as const;

/** What turns of the wheel, round its own middle, with its axle along z: rims, spokes and the bulbs on them. */
const wheelRound = (shapes: Shapes, bright: number): { frame: THREE.BufferGeometry; bulbs: THREE.BufferGeometry } => {
  const frame = new Builder();
  const bulbs = new Builder();
  const { radius, cabins } = WHEEL;
  const at = (i: number, r: number): [number, number] => [Math.cos((i / cabins) * Math.PI * 2) * r, Math.sin((i / cabins) * Math.PI * 2) * r];
  for (const z of [-0.9, 0.9]) {
    for (let i = 0; i < cabins; i++) {
      const [ax, ay] = at(i, radius);
      const [bx, by] = at(i + 1, radius);
      const [cx, cy] = at(i, radius * 0.62);
      const [dx, dy] = at(i + 1, radius * 0.62);
      frame.link(shapes.box, CREAM, ax, ay, z, bx, by, z, 0.13);
      frame.link(shapes.box, '#c8352c', cx, cy, z, dx, dy, z, 0.09);
      frame.link(shapes.box, i % 2 ? '#c8352c' : CREAM, 0, 0, z * 0.7, ax, ay, z, 0.1);
      // Zigzag between the two rings.
      frame.link(shapes.box, CREAM, cx, cy, z, bx, by, z, 0.055);
      for (let k = 0; k < 4; k++) {
        const t = k / 4;
        bulbs.part(shapes.bead, bulb(i % 2 ? '#ffb84d' : '#fff0c8', bright), ax + (bx - ax) * t, ay + (by - ay) * t, z * 1.12, 0.07, 0.07, 0.07);
      }
      for (let k = 2; k < 9; k++) bulbs.part(shapes.bead, bulb(['#ff5a3c', '#ffd23c', '#4fc3ff', '#6fe08a'][i % 4] ?? '#ffd23c', bright), (ax * k) / 9, (ay * k) / 9, z * 0.75 + (z * 0.37 * k) / 9, 0.06, 0.06, 0.06);
    }
  }
  // Rods across, for the cabins to hang on.
  for (let i = 0; i < cabins; i++) {
    const [x, y] = at(i, radius);
    frame.link(shapes.rod, '#8d959b', x, y, -0.9, x, y, 0.9, 0.05);
  }
  frame.link(shapes.rod, '#59616a', 0, 0, -1.5, 0, 0, 1.5, 0.45);
  bulbs.part(shapes.ball, bulb('#ffd98a', bright * 0.7), 0, 0, 1.45, 0.42, 0.42, 0.2);
  return { frame: frame.geometry(), bulbs: bulbs.geometry() };
};

/** A cabin under its rod: a tub with a roof, white, to be tinted. */
const cabin = (shapes: Shapes): THREE.BufferGeometry => {
  const b = new Builder();
  b.part(shapes.box, '#ffffff', 0, -1.35, 0, 1.15, 0.62, 1.25);
  b.part(shapes.box, '#e9e4d8', 0, -1.02, 0, 1.25, 0.08, 1.35);
  b.part(shapes.pyramid, '#ffffff', 0, -0.12, 0, 0.98, 0.4, 0.98, 0, Math.PI / 4);
  for (const x of [-0.5, 0.5]) for (const z of [-0.55, 0.55]) b.link(shapes.box, '#d8d3c6', x, -1, z, x * 0.9, -0.3, z * 0.9, 0.05);
  return b.geometry();
};

/** A round of wooden horses under a striped roof, round its own middle. */
const carousel = (shapes: Shapes, bright: number): { body: THREE.BufferGeometry; bulbs: THREE.BufferGeometry } => {
  const body = new Builder();
  const bulbs = new Builder();
  const sides = 16;
  const roof = 3.4;
  body.part(shapes.wheel, '#8a5a3a', 0, 0.2, 0, 3.1, 0.4, 3.1);
  body.part(shapes.wheel, '#b9443a', 0, 1.9, 0, 0.7, 3, 0.7);
  for (let i = 0; i < sides; i++) {
    const [a, b] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
    const [ax, az, bx, bz] = [Math.sin(a) * roof, Math.cos(a) * roof, Math.sin(b) * roof, Math.cos(b) * roof];
    const color = i % 2 ? '#c8352c' : CREAM;
    body.triangle(color, [ax, 3.4, az, bx, 3.4, bz, 0, 4.9, 0]);
    body.quad(i % 2 ? CREAM : '#c8352c', [ax, 2.95, az, bx, 2.95, bz, bx, 3.4, bz, ax, 3.4, az]);
    body.triangle('#7a5a40', [bx, 3.35, bz, ax, 3.35, az, 0, 4.6, 0]);
    bulbs.part(shapes.bead, bulb('#ffdf9a', bright), ax * 1.01, 3.42, az * 1.01, 0.07, 0.07, 0.07);
    bulbs.part(shapes.bead, bulb('#ffb84d', bright), (ax + bx) * 0.507, 2.95, (az + bz) * 0.507, 0.055, 0.055, 0.055);
    if (i % 2) continue;
    // A horse on its pole: body, neck, head, legs and a saddle.
    const [r, lift] = [2.4, 0.95 + (i % 4 ? 0.25 : 0)];
    body.frame(Math.sin(a) * r, 0, Math.cos(a) * r, a + Math.PI / 2);
    const coat = ['#f1ebdd', '#5b4334', '#c79a62', '#2f2b2a'][(i / 2) % 4] ?? '#f1ebdd';
    body.link(shapes.rod, '#d8b04a', 0, 0.4, 0, 0, 3.3, 0, 0.03);
    body.part(shapes.ball, coat, 0, lift, 0, 0.17, 0.2, 0.42);
    body.link(shapes.box, coat, 0, lift + 0.08, 0.32, 0, lift + 0.48, 0.52, 0.13, 0.17);
    body.link(shapes.box, coat, 0, lift + 0.5, 0.48, 0, lift + 0.36, 0.78, 0.12, 0.13);
    body.part(shapes.box, BRIGHT[i % BRIGHT.length] ?? '#c8352c', 0, lift + 0.18, -0.04, 0.3, 0.07, 0.3);
    for (const [x, z, k] of [[-0.09, 0.28, 0.2], [0.09, 0.3, 0.12], [-0.09, -0.3, -0.14], [0.09, -0.28, -0.2]] as const) body.link(shapes.box, coat, x, lift - 0.1, z, x, lift - 0.62, z + k, 0.065);
    body.frame();
  }
  body.link(shapes.rod, '#d8b04a', 0, 4.8, 0, 0, 5.7, 0, 0.05);
  bulbs.part(shapes.bead, bulb('#ffd23c', bright), 0, 5.75, 0, 0.14, 0.14, 0.14);
  return { body: body.geometry(), bulbs: bulbs.geometry() };
};

/** A stall with a striped awning and something to eat or to win, open towards local +z. */
const stall = (kit: Kit, x: number, y: number, z: number, yaw: number, color: string, bright: number, i: number): void => {
  const { sets, shapes, rng } = kit;
  const s = sets.shell.frame(x, y, z, yaw);
  const wide = 3.2;
  s.part(shapes.box, '#d9d0bb', 0, 1.2, -1.1, wide, 2.4, 0.08);
  for (const side of [-1, 1]) s.part(shapes.box, '#cfc5ae', (side * wide) / 2, 1.2, -0.45, 0.08, 2.4, 1.3);
  s.part(shapes.box, color, 0, 0.5, 0.25, wide, 1, 0.1);
  s.part(shapes.box, '#8a6a45', 0, 1.02, 0.28, wide + 0.1, 0.06, 0.5);
  const strips = 8;
  for (let k = 0; k < strips; k++) {
    const [a, b] = [(k / strips - 0.5) * (wide + 0.3), ((k + 1) / strips - 0.5) * (wide + 0.3)];
    const cloth = k % 2 ? CREAM : color;
    s.quad(cloth, [a, 2.3, 1, b, 2.3, 1, b, 2.95, -1.15, a, 2.95, -1.15]);
    s.quad(cloth, [a, 2.08, 1, b, 2.08, 1, b, 2.3, 1, a, 2.3, 1]);
    sets.glow.frame(x, y, z, yaw).part(shapes.bead, bulb('#ffd695', bright), (a + b) / 2, 2.04, 1.02, 0.04, 0.05, 0.04);
  }
  // Prizes and jars on the shelf at the back, in the light of the stall.
  sets.glow.part(shapes.box, bulb('#ffcf8a', bright * 0.16), 0, 1.7, -1.04, wide - 0.2, 1, 0.02);
  for (let k = 0; k < 9; k++) s.part(shapes.bead, rng.pick(BRIGHT), (k / 8 - 0.5) * (wide - 0.6), 1.42 + (k % 2) * 0.42, -0.95, 0.13, 0.16, 0.1);
  sign(sets.signs, bannerRect(sponsor(i)), x + Math.sin(yaw) * 0.32, y + 0.55, z + Math.cos(yaw) * 0.32, Math.sin(yaw), Math.cos(yaw), 1.9, 0.42);
};

/** The big top: striped walls, a roof up to two king poles, and flags on them. */
const bigTop = (kit: Kit, x: number, y: number, z: number, yaw: number): void => {
  const { sets, shapes } = kit;
  const s = sets.shell.frame(x, y, z, yaw);
  const sides = 28;
  const ring = (i: number, r: number): [number, number] => [Math.sin((i / sides) * Math.PI * 2) * r * 1.35, Math.cos((i / sides) * Math.PI * 2) * r];
  for (let i = 0; i < sides; i++) {
    const color = i % 2 ? '#b9352c' : CREAM;
    const [ax, az] = ring(i, 6.2);
    const [bx, bz] = ring(i + 1, 6.2);
    const [cx, cz] = ring(i, 2.1);
    const [dx, dz] = ring(i + 1, 2.1);
    s.quad(color, [ax, 0, az, bx, 0, bz, bx, 3, bz, ax, 3, az]);
    s.quad(color, [ax, 3, az, bx, 3, bz, dx, 5.3, dz, cx, 5.3, cz]);
    s.triangle(color, [cx, 5.3, cz, dx, 5.3, dz, 0, 7.2, 0]);
  }
  for (const [px, k] of [[0, 0], [-1.9, 1], [1.9, 2]] as const) {
    s.link(shapes.rod, '#6b4a30', px, 5, 0, px, 8.1 - (k ? 0.9 : 0), 0, 0.06);
    const top = 8 - (k ? 0.9 : 0);
    s.triangle(CANVAS[k + 1] ?? '#2d6fb0', [px, top, 0, px, top - 0.5, 0, px + 1.1, top - 0.25, 0]);
    s.triangle(CANVAS[k + 1] ?? '#2d6fb0', [px, top - 0.5, 0, px, top, 0, px + 1.1, top - 0.25, 0]);
  }
};

/** Planks on scaffolding, five rows up, with people on them. Faces local +z. */
const bleachers = (kit: Kit, x: number, z: number, yaw: number, length: number, ground: (x: number, z: number) => number): void => {
  const { sets, shapes, spectators, rng } = kit;
  const y = ground(x, z);
  const s = sets.shell.frame(x, y, z, yaw);
  const [rows, deep, rise] = [5, 0.72, 0.42];
  for (let row = 0; row < rows; row++) {
    const top = 0.45 + row * rise;
    s.part(shapes.box, '#a47c50', 0, top, -row * deep, length, 0.05, 0.3);
    s.part(shapes.box, '#86633f', 0, top - 0.32, -row * deep + 0.36, length, 0.04, 0.34);
    for (let i = 0; i < length / 0.62 - 1; i++) {
      if (rng.next() < 0.28) continue;
      const sx = (i + 1) * 0.62 - length / 2;
      const [wx, wz] = [x + Math.cos(yaw) * sx - Math.sin(yaw) * row * deep, z - Math.sin(yaw) * sx - Math.cos(yaw) * row * deep];
      spectators.add(wx, y + top - 0.45, wz, yaw + rng.range(-0.25, 0.25), randomLook(rng), true, rng.range(0.9, 1.04), rng.next(), row >= 2);
    }
  }
  for (let i = 0; i <= Math.round(length / 2); i++) {
    const px = (i / Math.round(length / 2) - 0.5) * (length - 0.1);
    s.link(shapes.box, '#8d959b', px, 0, 0.3, px, 0.4 + (rows - 1) * rise, -(rows - 1) * deep, 0.06);
    s.link(shapes.box, '#8d959b', px, 0, -(rows - 1) * deep, px, 1.4 + (rows - 1) * rise, -(rows - 1) * deep - 0.1, 0.06);
  }
  s.part(shapes.box, '#8d959b', 0, 1.4 + (rows - 1) * rise, -(rows - 1) * deep - 0.1, length, 0.06, 0.06);
};

/** A pumpkin of the size that wins prizes, on its bed of straw. */
const pumpkin = (kit: Kit, x: number, z: number): void => {
  const { sets, shapes, rng, site } = kit;
  const size = rng.range(0.2, 0.42);
  const y = site.height(x, z);
  const color = rng.pick(['#e07a1f', '#d9661a', '#ea9233']);
  sets.straw.frame(x, y, z).part(shapes.dot, '#e0c078', 0, 0.02, 0, size * 1.7, 0.05, size * 1.7);
  sets.matte.frame(x, y + 0.03, z, rng.range(0, 6));
  // Ribs: five flattened balls, turned against each other.
  for (let i = 0; i < 5; i++) sets.matte.part(shapes.ball, color, 0, size * 0.68, 0, size * 0.62, size * 0.7, size * 1.08, 0, (i / 5) * Math.PI);
  sets.matte.link(shapes.taper, '#55692f', 0, size * 1.25, 0, size * 0.12, size * 1.68, 0, size * 0.1);
};

/** A string of bulbs that hangs between two points. */
const lights = (kit: Kit, a: readonly [number, number, number], b: readonly [number, number, number], sag: number, bright: number): void => {
  const { sets, shapes } = kit;
  const count = Math.max(4, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.8));
  const at = (t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  sets.glow.frame();
  sets.shell.frame();
  for (let i = 0; i < count; i++) {
    const [p, q] = [at(i / count), at((i + 1) / count)];
    sets.shell.link(shapes.box, '#26282c', ...p, ...q, 0.016);
    if (i > 0) sets.glow.part(shapes.bead, bulb('#ffd695', bright), p[0], p[1] - 0.06, p[2], 0.045, 0.06, 0.045);
  }
};

/** Where the rides stand: behind the far fence, in the picture of whoever comes down the front straight or looks from the stand. */
const rides = (site: Site): { wheel: { x: number; z: number }; round: { x: number; z: number } } => {
  const { venue, def } = site.track;
  // On the side of the wide end, which changes in the mirror.
  const wide = def.mirrored ? 1 : -1;
  const middle = (venue.x0 + venue.x1) / 2;
  return { wheel: { x: middle + wide * 7, z: venue.z1 + 11 }, round: { x: middle - wide * 11, z: venue.z1 + 7.5 } };
};

/** The county fair round the clay oval: a big wheel, a carousel, the big top, stalls, bleachers and prize pumpkins. */
export const fair = (kit: Kit, canopy: Canopy, terrain: Terrain, root: THREE.Object3D): VenueLife => {
  const { site, sets, shapes, rng, cloth } = kit;
  const rect = site.track.venue;
  const bright = BULBS[site.time];
  const night = site.time === 'night';
  const ground = (x: number, z: number): number => outside(site, terrain, x, z);
  const { wheel, round } = rides(site);
  const own: (THREE.BufferGeometry | THREE.Material)[] = [];
  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  const shine = new THREE.MeshBasicMaterial({ vertexColors: true });
  const tinted = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 });
  own.push(solid, shine, tinted);

  // The big wheel on its two trestles.
  const wy = ground(wheel.x, wheel.z);
  const turning = new THREE.Group();
  turning.position.set(wheel.x, wy + WHEEL.hub, wheel.z);
  const { frame, bulbs } = wheelRound(shapes, bright);
  turning.add(new THREE.Mesh(frame, solid), new THREE.Mesh(bulbs, shine));
  root.add(turning);
  const tub = cabin(shapes);
  const cabins = new THREE.InstancedMesh(tub, tinted, WHEEL.cabins);
  for (let i = 0; i < WHEEL.cabins; i++) cabins.setColorAt(i, new THREE.Color(CANVAS[i % CANVAS.length]));
  // They move: a sphere round the whole wheel does for all of them.
  cabins.boundingSphere = new THREE.Sphere(new THREE.Vector3(wheel.x, wy + WHEEL.hub, wheel.z), WHEEL.radius + 3);
  root.add(cabins);
  own.push(frame, bulbs, tub);
  sets.shell.frame(wheel.x, wy, wheel.z);
  for (const z of [-1.7, 1.7]) {
    for (const x of [-5.2, 5.2]) sets.shell.link(shapes.box, '#e8e0cc', x, 0, z * 1.5, 0, WHEEL.hub, z, 0.32);
    sets.shell.link(shapes.box, '#c8352c', -3.1, WHEEL.hub * 0.4, z * 1.3, 3.1, WHEEL.hub * 0.4, z * 1.3, 0.2);
  }
  sets.shell.part(shapes.box, '#7d5636', 0, 0.3, 0, 7, 0.6, 5);
  sets.shell.part(shapes.box, '#2d6fb0', 4.4, 1.3, 2.4, 1.5, 2.6, 1.4);

  const spinning = new THREE.Group();
  spinning.position.set(round.x, ground(round.x, round.z), round.z);
  const horses = carousel(shapes, bright);
  spinning.add(new THREE.Mesh(horses.body, solid), new THREE.Mesh(horses.bulbs, shine));
  root.add(spinning);
  own.push(horses.body, horses.bulbs);

  const wide = Math.sign(round.x - wheel.x);
  const topX = wheel.x - wide * 19;
  bigTop(kit, topX, ground(topX, rect.z1 + 12), rect.z1 + 12, 0.2);

  // A street of stalls along the far fence, their fronts to the track, wherever no ride stands, and one more at each end.
  let n = 0;
  const row = (x: number, z: number, yaw: number): void => {
    stall(kit, x, ground(x, z), z, yaw, CANVAS[n % CANVAS.length] ?? '#c8352c', bright, n);
    n++;
  };
  for (let x = rect.x0 + 2; x < rect.x1 - 1; x += 4.6) if (Math.abs(x - round.x) > 5.5 && Math.abs(x - wheel.x) > 2) row(x, rect.z1 + 3.2, Math.PI);
  for (const side of [-1, 1]) for (const dz of [2.5, 7.5]) row(side < 0 ? rect.x0 - 3 : rect.x1 + 3, rect.z1 - dz, (side < 0 ? 1 : -1) * (Math.PI / 2));

  // People on planks at both ends, where the passing is done.
  const middle = (site.core.z0 + site.core.z1) / 2;
  bleachers(kit, rect.x0 - 1.4, middle - 5, Math.PI / 2, 9, ground);
  bleachers(kit, rect.x1 + 1.4, middle - 5, -Math.PI / 2, 9, ground);

  // Lamps on poles, with bulbs strung from one to the next along the far side and behind the drivers.
  const poles = fairLamps(site);
  const taken = occupied(kit);
  poles.forEach(({ x, z, aimZ }, i) => {
    taken.push([x, z, 0.5]);
    const y = ground(x, z);
    const yaw = aimZ > z ? 0 : Math.PI;
    sets.shell.frame(x, y, z, yaw);
    sets.shell.link(shapes.taper, '#6b4a30', 0, 0, 0, 0, POLE, 0, 0.12);
    sets.shell.part(shapes.box, '#4b3a2a', 0, POLE - 0.15, 0.1, 1.3, 0.1, 0.1);
    for (const px of [-0.42, 0.42]) {
      sets.shell.part(shapes.box, '#30343b', px, POLE + 0.05, 0.2, 0.46, 0.3, 0.2, 0.6);
      sets.glow.frame(x, y, z, yaw).part(shapes.box, bulb('#fff0d0', night ? 7 : 1.8), px, POLE, 0.31, 0.38, 0.22, 0.015, 0.6);
    }
    const next = poles[i + 1];
    if (next && i !== 2) lights(kit, [x, y + POLE - 1, z], [next.x, ground(next.x, next.z) + POLE - 1, next.z], 1.3, bright);
    if (!night || i % 3 === 1) return;
    const lamp = new THREE.PointLight('#ffe6c0', 90, 34, 1.8);
    lamp.position.set(x, y + POLE - 0.2, z + (aimZ > z ? 0.6 : -0.6));
    root.add(lamp);
  });
  for (const side of [0.25, 0.75]) {
    const x = rect.x0 + (rect.x1 - rect.x0) * side;
    cloth.bunting(BRIGHT, [x - 5, ground(x - 5, rect.z1 + 0.3) + 2, rect.z1 + 0.3], [x + 5, ground(x + 5, rect.z1 + 0.3) + 2, rect.z1 + 0.3], 0.35);
    sets.shell.frame();
    for (const px of [x - 5, x + 5]) sets.shell.link(shapes.rod, '#6b4a30', px, ground(px, rect.z1 + 0.3), rect.z1 + 0.3, px, ground(px, rect.z1 + 0.3) + 2.1, rect.z1 + 0.3, 0.035);
  }

  paddock(kit);
  loose(kit);
  crowd(kit, rect, 12, taken);
  dressing(kit, rect, true);
  postAndRail(kit, rect, '#e6dfcf');
  for (const [x, z] of spots(kit, rect, 16, 0.5, taken)) pumpkin(kit, x, z);
  // Fairgoers between the stalls and the rides.
  for (let i = 0; i < 26; i++) {
    const x = rng.range(rect.x0, rect.x1);
    const z = rect.z1 + rng.range(5.2, 6.6);
    if (Math.abs(x - round.x) < 4) continue;
    kit.spectators.add(x, ground(x, z), z, rng.range(-Math.PI, Math.PI), randomLook(rng), false, rng.next() < 0.3 ? 0.68 : rng.range(0.92, 1.04), rng.next(), true);
  }
  treeLine(kit, canopy, rect, 26, '#b08a3e', ground, (x, z) => z < rect.z1 + 4 || Math.hypot(x - wheel.x, z - wheel.z) > 14);

  const place = new THREE.Matrix4();
  const life = (time: number): void => {
    turning.rotation.z = time * WHEEL.speed;
    spinning.rotation.y = time * 0.5;
    for (let i = 0; i < WHEEL.cabins; i++) {
      const a = (i / WHEEL.cabins) * Math.PI * 2 + time * WHEEL.speed;
      place.makeTranslation(wheel.x + Math.cos(a) * WHEEL.radius, wy + WHEEL.hub + Math.sin(a) * WHEEL.radius, wheel.z);
      cabins.setMatrixAt(i, place);
    }
    cabins.instanceMatrix.needsUpdate = true;
  };
  life(0);
  return {
    update: life,
    dispose: () => {
      for (const o of own) o.dispose();
      cabins.dispose();
    },
  };
};
