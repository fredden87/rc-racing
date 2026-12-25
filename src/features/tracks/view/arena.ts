import * as THREE from 'three';
import type { Rect } from '../types';
import { bannerRect, sign } from './atlas';
import type { BannerId } from './atlas';
import type { Site } from './kit';
import { still } from './outskirts';
import type { VenueLife } from './outskirts';
import { chair, figure, randomLook } from './people';
import { BRIGHT, pitTable, sponsor } from './props';
import type { Kit } from './props';
import { crowd, facingTrack, loose, occupied, spots } from './surroundings';

/** Rows of seats round the floor, and the metres each lies further back and higher than the one before. */
const ROWS = 10;
const DEEP = 0.84;
const RISE = 0.42;
/** Height of the first row, and of the gangway between it and the boards. */
const FIRST = 1.15;
const GANGWAY = 1.3;
const BOARDS = 1.15;
const PITCH = 0.58;
/** Half the width of the tunnels the cars and their drivers come in through. */
const TUNNEL = 2.1;
const RIG = 8.6;
const ROOF = 12;
/** Rows whose people are seen from close by. */
const NEAR_ROWS = 1;

/** Where the spotlights hang and the spot on the floor each is aimed at. */
export const arenaLamps = (site: Site): { x: number; z: number; aimX: number; aimZ: number }[] => {
  const { core } = site;
  const out: { x: number; z: number; aimX: number; aimZ: number }[] = [];
  const across = 6;
  for (let i = 0; i < across; i++)
    for (const side of [-1, 0, 1]) {
      const x = core.x0 + ((core.x1 - core.x0) * (i + 0.5)) / across;
      const z = (core.z0 + core.z1) / 2 + (side * (core.z1 - core.z0)) / 2.9;
      out.push({ x: x * 0.92, z, aimX: x, aimZ: z + side * 1.2 });
    }
  return out;
};

/** One side of the floor: where its middle is, which way it looks and how long it is. */
interface Side {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly length: number;
  readonly tunnel: boolean;
}

const sidesOf = (rect: Rect): Side[] => {
  const w = rect.x1 - rect.x0;
  const d = rect.z1 - rect.z0;
  const mx = (rect.x0 + rect.x1) / 2;
  const mz = (rect.z0 + rect.z1) / 2;
  return [
    { x: mx, z: rect.z0, yaw: 0, length: w, tunnel: false },
    { x: mx, z: rect.z1, yaw: Math.PI, length: w, tunnel: false },
    { x: rect.x0, z: mz, yaw: Math.PI / 2, length: d, tunnel: true },
    { x: rect.x1, z: mz, yaw: -Math.PI / 2, length: d, tunnel: true },
  ];
};

/** The boards round the floor, with the names of those who paid for it all. Local +z looks at the track. */
const boards = (kit: Kit, side: Side, index: number): void => {
  const { sets, shapes } = kit;
  const half = side.length / 2;
  const [nx, nz] = [Math.sin(side.yaw), Math.cos(side.yaw)];
  const stretches = side.tunnel ? [[-half, -TUNNEL], [TUNNEL, half]] as const : [[-half, half]] as const;
  for (const [from, to] of stretches) {
    const long = to - from;
    const at = (from + to) / 2;
    sets.gloss.frame(side.x, 0, side.z, side.yaw);
    sets.gloss.part(shapes.box, '#e9e6dd', at, BOARDS / 2, -0.06, long, BOARDS, 0.08);
    sets.gloss.part(shapes.box, '#f26a1b', at, 0.09, -0.01, long, 0.18, 0.03);
    sets.gloss.part(shapes.box, '#23272e', at, BOARDS + 0.02, -0.06, long, 0.05, 0.14);
    const count = Math.floor(long / 2.9);
    for (let i = 0; i < count; i++) {
      const s = from + (long * (i + 0.5)) / count;
      sign(sets.signs, bannerRect(sponsor(i + index * 3)), side.x + Math.cos(side.yaw) * s + nx * 0.005, 0.66, side.z - Math.sin(side.yaw) * s + nz * 0.005, nx, nz, 2.5, 0.62);
    }
  }
};

/** Steps, seats and the people in them along one side. Every row is longer than the last, so that the four sides meet in the corners. */
const stand = (kit: Kit, side: Side, rng: Kit['rng']): void => {
  const { sets, shapes, spectators } = kit;
  const { shell } = sets;
  const [c, s] = [Math.cos(side.yaw), Math.sin(side.yaw)];
  const half = side.length / 2;
  const put = (sx: number, sz: number): readonly [number, number] => [side.x + c * sx + s * sz, side.z - s * sx + c * sz];
  shell.frame(side.x, 0, side.z, side.yaw);
  shell.part(shapes.box, '#3a3d44', 0, 0.02, -GANGWAY / 2 - 0.1, side.length + GANGWAY * 2, 0.04, GANGWAY);
  for (let row = 0; row < ROWS; row++) {
    const near = GANGWAY + row * DEEP;
    const top = FIRST + row * RISE;
    // The ends of a row lie under those of the next side.
    const reach = half + near + (side.tunnel ? DEEP : 0);
    const open = side.tunnel && top < 3.4 ? TUNNEL + 0.15 : 0;
    const pieces = open > 0 ? [[-reach, -open], [open, reach]] as const : [[-reach, reach]] as const;
    shell.frame(side.x, 0, side.z, side.yaw);
    for (const [from, to] of pieces) {
      const low = open > 0 || !side.tunnel || row === 0 ? 0 : 3.1;
      shell.part(shapes.box, row % 2 ? '#4a4d54' : '#51545b', (from + to) / 2, (top + low) / 2, -near - DEEP / 2, to - from, top - low, DEEP);
      shell.part(shapes.box, '#82868d', (from + to) / 2, top + 0.004, -near - 0.02, to - from, 0.012, 0.05);
    }
    const seats = Math.floor((reach * 2 - 0.4) / PITCH);
    for (let i = 0; i < seats; i++) {
      const sx = (i - (seats - 1) / 2) * PITCH;
      if (Math.abs(sx) < open + 0.3) continue;
      // Gangways run straight up, whatever the length of the row.
      const aisle = Math.abs(((sx + 400) % 7.6) - 3.8) < 0.36;
      shell.frame(side.x, 0, side.z, side.yaw);
      if (aisle) {
        shell.part(shapes.box, '#c9b24a', sx, top + 0.012, -near - 0.04, 0.66, 0.012, 0.05);
        shell.part(shapes.box, '#5c6068', sx, top + RISE / 4, -near - DEEP + 0.15, 0.66, RISE / 2, 0.3);
        continue;
      }
      const at = -near - DEEP * 0.58;
      const color = row > 6 ? '#8f3417' : (i + row * 3) % 11 === 0 ? '#c9571b' : '#b84a18';
      shell.part(shapes.box, color, sx, top + 0.41, at, 0.46, 0.05, 0.4);
      shell.part(shapes.box, color, sx, top + 0.62, at - 0.21, 0.46, 0.4, 0.045, -0.12);
      // Sold out, but for those who are getting something to eat.
      if (rng.next() < 0.3 + row * 0.015) continue;
      const [wx, wz] = put(sx, at);
      spectators.add(wx, top - 0.06, wz, side.yaw + rng.range(-0.25, 0.25), randomLook(rng), true, rng.range(0.92, 1.04), rng.next(), row >= NEAR_ROWS);
    }
  }
  // The rail in front of the first row.
  sets.metal.frame(side.x, 0, side.z, side.yaw);
  const rail = side.tunnel ? [[-half - 1, -TUNNEL - 0.2], [TUNNEL + 0.2, half + 1]] as const : [[-half - 1, half + 1]] as const;
  for (const [from, to] of rail) {
    const posts = Math.round((to - from) / 2.4);
    for (let i = 0; i <= posts; i++) {
      const x = from + ((to - from) * i) / posts;
      sets.metal.link(shapes.rod, '#aeb3b8', x, 0, -GANGWAY + 0.04, x, FIRST + 0.8, -GANGWAY + 0.04, 0.022);
    }
    for (const up of [0.4, 0.8]) sets.metal.link(shapes.rod, '#aeb3b8', from, FIRST + up, -GANGWAY + 0.04, to, FIRST + up, -GANGWAY + 0.04, 0.02);
  }
};

/** The way in for cars, crews and the clay itself, with a curtain at the end of it. */
const tunnel = (kit: Kit, side: Side): void => {
  const { sets, shapes, rng } = kit;
  const s = sets.shell.frame(side.x, 0, side.z, side.yaw);
  const deep = GANGWAY + ROWS * DEEP;
  for (const edge of [-1, 1]) s.part(shapes.box, '#2b2e35', edge * (TUNNEL + 0.1), 1.55, -deep / 2 - 0.2, 0.12, 3.1, deep - 0.6);
  s.part(shapes.box, '#24272d', 0, 3.12, -deep / 2 - 0.6, TUNNEL * 2 + 0.4, 0.12, deep - 1.2);
  s.part(shapes.box, '#33363d', 0, 0.02, -deep / 2, TUNNEL * 2, 0.04, deep);
  for (let i = 0; i < 12; i++) s.part(shapes.box, i % 2 ? '#15161a' : '#1c1e23', (i - 5.5) * (TUNNEL / 6), 1.5, -4.6 - (i % 2) * 0.05, TUNNEL / 5.6, 3, 0.06);
  s.part(shapes.box, '#15181d', 0, 3.55, -GANGWAY - DEEP, TUNNEL * 2 + 0.5, 0.86, 0.1);
  const [nx, nz] = [Math.sin(side.yaw), Math.cos(side.yaw)];
  const out = GANGWAY + DEEP - 0.06;
  sign(sets.screens, bannerRect('venue'), side.x - nx * out, 3.55, side.z - nz * out, nx, nz, 3.2, 0.72);
  // A gate in the boards, shut while cars are out, and two stewards who mind it.
  sets.gloss.frame(side.x, 0, side.z, side.yaw).part(shapes.box, '#f5b21b', 0, 0.5, -0.05, TUNNEL * 2, 0.9, 0.06);
  for (let i = -4; i <= 4; i++) sets.gloss.part(shapes.box, '#1d2026', i * 0.47, 0.5, -0.015, 0.12, 0.9, 0.01, 0, 0, 0.5);
  const c = Math.cos(side.yaw);
  for (const sx of [-1.3, 1.2]) {
    const [x, z] = [side.x + c * sx - nx * 0.7, side.z - nx * sx - nz * 0.7];
    figure(sets.matte, shapes, x, 0.04, z, side.yaw + rng.range(-0.3, 0.3), { ...randomLook(rng), vest: '#e8d23a' }, 'stand');
  }
};

/** A square truss of four tubes and their lacing between two points at one height. */
const truss = (kit: Kit, ax: number, az: number, bx: number, bz: number, y: number, color = '#8b9098'): void => {
  const { shell } = kit.sets;
  const { shapes } = kit;
  const length = Math.hypot(bx - ax, bz - az);
  shell.frame(ax, y, az, Math.atan2(bx - ax, bz - az));
  const w = 0.19;
  for (const sx of [-w, w]) for (const sy of [-w, w]) shell.part(shapes.box, color, sx, sy, length / 2, 0.05, 0.05, length);
  const n = Math.round(length / 0.7);
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * length, ((i + 1) / n) * length];
    const turn = i % 2 ? w : -w;
    for (const sx of [-w, w]) shell.link(shapes.box, color, sx, turn, a, sx, -turn, b, 0.028);
    shell.link(shapes.box, color, turn, -w, a, -turn, -w, b, 0.028);
  }
};

/** Shafts of light in the dusty air under the spots: brightest at the lamp, gone at the floor. */
const shafts = (lamps: ReturnType<typeof arenaLamps>): THREE.Mesh => {
  const sides = 14;
  const positions: number[] = [];
  const facing: number[] = [];
  const fade: number[] = [];
  const index: number[] = [];
  for (const lamp of lamps) {
    const start = positions.length / 3;
    for (const [x, y, z, r, glow] of [[lamp.x, RIG - 0.5, lamp.z, 0.16, 1], [lamp.aimX, 0.4, lamp.aimZ, 2.5, 0]] as const)
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        positions.push(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
        facing.push(Math.cos(a), 0.28, Math.sin(a));
        fade.push(glow);
      }
    for (let i = 0; i < sides; i++) {
      const [a, b] = [start + i, start + i + sides + 1];
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(facing, 3));
  geometry.setAttribute('aFade', new THREE.Float32BufferAttribute(fade, 1));
  geometry.setIndex(index);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
attribute float aFade;
varying float vFade;
varying vec3 vNormalSeen;
varying vec3 vSeen;
void main() {
  vec4 seen = modelViewMatrix * vec4(position, 1.0);
  vFade = aFade;
  vNormalSeen = normalMatrix * normal;
  vSeen = seen.xyz;
  gl_Position = projectionMatrix * seen;
}`,
    // Thin at its outline, and never a wall in front of the lens.
    fragmentShader: /* glsl */ `
varying float vFade;
varying vec3 vNormalSeen;
varying vec3 vSeen;
void main() {
  // At the edge of a triangle both may stray outside 0..1, and a power of less than nothing is not a number.
  float across = clamp(abs(dot(vNormalSeen, vSeen)) / max(1e-4, length(vNormalSeen) * length(vSeen)), 0.0, 1.0);
  float k = pow(across, 2.6) * pow(clamp(vFade, 0.0, 1.0), 1.5) * smoothstep(1.0, 6.0, length(vSeen));
  gl_FragColor = vec4(vec3(0.80, 0.88, 1.0) * k * 0.1, 1.0);
}`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
};

/** The rig over the floor: trusses, spotlights and a cube with the names on it. */
const rig = (kit: Kit, night: boolean, root: THREE.Object3D): void => {
  const { site, sets, shapes } = kit;
  const { core } = site;
  const rect = site.track.venue;
  const lamps = arenaLamps(site);
  const [x0, x1] = [core.x0 - 1, core.x1 + 1];
  const rows = [...new Set(lamps.map((l) => l.z))].sort((a, b) => a - b);
  for (const z of rows) truss(kit, x0, z, x1, z, RIG);
  const [front, back] = [rows[0] ?? 0, rows.at(-1) ?? 0];
  for (const x of [x0, x1]) truss(kit, x, front, x, back, RIG);
  for (const x of [x0, x1]) for (const z of [front, back]) sets.shell.frame().link(shapes.tube, '#3a3d44', x, RIG, z, x, ROOF, z, 0.02);
  for (const lamp of lamps) {
    const s = sets.shell.frame(lamp.x, RIG - 0.42, lamp.z, 0);
    s.part(shapes.box, '#1b1d22', 0, 0.12, 0, 0.36, 0.05, 0.05);
    s.part(shapes.rod, '#1b1d22', 0, -0.02, 0, 0.17, 0.42, 0.17, 0.12 * Math.sign(lamp.aimZ - lamp.z));
    sets.glow.frame(lamp.x, RIG - 0.65, lamp.z).part(shapes.rod, new THREE.Color('#eef4ff').multiplyScalar(night ? 7 : 2.4), 0, 0, 0, 0.145, 0.02, 0.145, 0.12 * Math.sign(lamp.aimZ - lamp.z));
  }
  // The cube over the middle, one screen to each side.
  const [mx, mz] = [(core.x0 + core.x1) / 2, (rows[1] ?? 0) + 3.4];
  const cube = sets.shell.frame(mx, 8.5, mz);
  cube.part(shapes.box, '#15171b', 0, 0, 0, 4.2, 2.3, 4.2);
  sets.glow.frame(mx, 8.5, mz);
  for (const y of [-1.17, 1.17])
    for (const e of [-2.12, 2.12]) {
      sets.glow.part(shapes.box, new THREE.Color('#f26a1b').multiplyScalar(1.5), 0, y, e, 4.3, 0.07, 0.07);
      sets.glow.part(shapes.box, new THREE.Color('#f26a1b').multiplyScalar(1.5), e, y, 0, 0.07, 0.07, 4.3);
    }
  for (const sx of [-1.6, 1.6]) for (const sz of [-1.6, 1.6]) cube.link(shapes.tube, '#3a3d44', sx, 1.1, sz, sx, ROOF - 8.5, sz, 0.02);
  const screen = (id: BannerId, y: number, h: number): void => {
    for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) sign(sets.screens, bannerRect(id), mx + nx * 2.12, 8.5 + y, mz + nz * 2.12, nx, nz, 3.8, h);
  };
  screen('venue', 0.52, 0.95);
  screen('tenths', -0.52, 0.95);
  // Roof beams that disappear into the dark.
  const out = GANGWAY + ROWS * DEEP + 1.4;
  for (let x = rect.x0 - out + 2; x < rect.x1 + out; x += 6.2) truss(kit, x, rect.z0 - out, x, rect.z1 + out, ROOF - 0.5, night ? '#33363e' : '#5b5f67');
  if (night) root.add(shafts(lamps));
};

/** A city arena on finals weekend: seats all round, everything dark but the track. */
export const arena = (kit: Kit, night: boolean, root: THREE.Object3D): VenueLife => {
  const { site, sets, shapes, rng } = kit;
  const rect = site.track.venue;
  const sides = sidesOf(rect);
  const out = GANGWAY + ROWS * DEEP + 1.4;
  const { shell } = sets;
  sides.forEach((side, index) => {
    boards(kit, side, index);
    stand(kit, side, rng);
    if (side.tunnel) tunnel(kit, side);
    // The wall behind the last row, with a ribbon of light round the whole house.
    const long = side.length + out * 2;
    const last = FIRST + ROWS * RISE;
    shell.frame(side.x, 0, side.z, side.yaw);
    shell.part(shapes.box, night ? '#1d1f26' : '#54575e', 0, ROOF / 2, -out - 0.1, long, ROOF, 0.2);
    shell.part(shapes.box, '#22252c', 0, last + 1.75, -out + 0.12, long, 0.9, 0.24);
    sets.glow.frame(side.x, 0, side.z, side.yaw);
    for (const y of [last + 1.27, last + 2.23]) sets.glow.part(shapes.box, new THREE.Color('#f26a1b').multiplyScalar(night ? 1.6 : 0.9), 0, y, -out + 0.22, long, 0.05, 0.05);
    const [nx, nz] = [Math.sin(side.yaw), Math.cos(side.yaw)];
    const count = Math.floor(long / 5);
    for (let i = 0; i < count; i++) {
      const s = ((i + 0.5) / count - 0.5) * long;
      const back = out - 0.26;
      sign(sets.screens, bannerRect(sponsor(i + index * 2)), side.x + Math.cos(side.yaw) * s - nx * back, last + 1.75, side.z - Math.sin(side.yaw) * s - nz * back, nx, nz, 3.2, 0.78);
      // Doors to the foyer, with light behind them.
      if (i % 3 === 1) sets.glow.part(shapes.box, new THREE.Color('#ffd9a0').multiplyScalar(night ? 0.8 : 0.9), s, FIRST + ROWS * RISE + 0.55, -out + 0.02, 1.5, 1.1, 0.03);
    }
  });
  const [x0, x1, z0, z1] = [rect.x0 - out, rect.x1 + out, rect.z0 - out, rect.z1 + out];
  shell.frame().quad(night ? '#15171c' : '#3a3d44', [x0, ROOF, z0, x1, ROOF, z0, x1, ROOF, z1, x0, ROOF, z1]);
  rig(kit, night, root);

  const taken = occupied(kit);
  loose(kit);
  const floor: Rect = { x0: rect.x0 + 0.6, x1: rect.x1 - 0.6, z0: rect.z0 + 0.6, z1: rect.z1 - 0.6 };
  for (const [x, z] of spots(kit, floor, 9, 0.95, taken, 1.3, true)) pitTable(kit, x, site.height(x, z), z, Math.round(facingTrack(kit, x, z) / (Math.PI / 2)) * (Math.PI / 2));
  for (const [x, z] of spots(kit, floor, 8, 0.5, taken, 1.35, true)) {
    const yaw = facingTrack(kit, x, z);
    chair(sets.matte, shapes, x, site.height(x, z), z, yaw, rng.pick(BRIGHT));
    if (rng.next() < 0.7) figure(sets.matte, shapes, x, site.height(x, z), z, yaw, randomLook(rng), 'sit');
  }
  crowd(kit, floor, 6, taken);
  return still;
};
