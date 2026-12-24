import * as THREE from 'three';
import { bannerRect, sign } from './atlas';
import { freeSpot } from './kit';
import { openWater } from './outskirts';
import type { Builder } from './kit';
import type { VenueLife } from './outskirts';
import { BRIGHT, crate, trackCone, tyreStack } from './props';
import type { Kit } from './props';
import { crowd, dressing, paddock, spots, venueRect } from './surroundings';

/** Metres of open quay between the club's ground and the water. */
export const QUAY = 7;

const PAINTS = ['#8e3b2a', '#23507a', '#2f6b52', '#a8642a', '#8b9095', '#c2b79c', '#5b2f3c', '#1f6d78'] as const;
const LONG = 6.06;
const WIDE = 2.44;
const TALL = 2.59;

/**
 * Upright folds of sheet metal on a wall that faces local z = side. Only their fronts: the sun on edges thinner than a
 * pixel sparkles across the yard.
 */
const folds = (builder: Builder, color: string, side: number, count: number, pitch: number, width: number, y0: number, y1: number, z: number): void => {
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * pitch;
    const a = x - (side * width) / 2;
    const b = x + (side * width) / 2;
    builder.quad(color, [a, y0, z, b, y0, z, b, y1, z, a, y1, z]);
  }
};

/** A shipping container lying along local x, ribbed on the sides somebody can see, with its doors at +x. */
const container = (kit: Kit, x: number, y: number, z: number, yaw: number, color: string, ribs: boolean): void => {
  const { sets, shapes } = kit;
  const dark = `#${new THREE.Color(color).multiplyScalar(0.55).getHexString()}`;
  sets.shell.frame(x, y, z, yaw);
  const face = ribs ? WIDE - 0.24 : WIDE - 0.12;
  sets.shell.part(shapes.box, ribs ? dark : color, 0, TALL / 2, 0, LONG - 0.1, TALL - 0.1, face);
  for (const side of [-1, 1]) {
    for (const h of [0.08, TALL - 0.08]) sets.shell.part(shapes.box, dark, 0, h, side * (WIDE / 2 - 0.05), LONG, 0.16, 0.1);
    for (const end of [-1, 1]) sets.shell.part(shapes.box, dark, end * (LONG / 2 - 0.06), TALL / 2, side * (WIDE / 2 - 0.06), 0.13, TALL, 0.13);
    if (ribs) folds(sets.shell, color, side, 14, 0.408, 0.31, 0.15, TALL - 0.15, side * (WIDE / 2 - 0.06));
  }
  if (!ribs) return;
  // Doors with their locking bars.
  sets.shell.part(shapes.box, dark, LONG / 2 - 0.04, TALL / 2, 0, 0.02, TALL - 0.3, 0.03);
  for (const bar of [-0.85, -0.35, 0.35, 0.85]) sets.metal.frame(x, y, z, yaw).link(shapes.rod, '#b5b9bd', LONG / 2 - 0.01, 0.2, bar, LONG / 2 - 0.01, TALL - 0.2, bar, 0.022);
};

/** Stacks side by side along z at x, their long sides or ends to the track. */
const stackRow = (kit: Kit, x: number, z0: number, z1: number, high: number): void => {
  const { rng } = kit;
  for (let z = z0; z + LONG <= z1; z += LONG + 0.35) {
    const levels = rng.int(1, high);
    for (let k = 0; k < levels; k++) container(kit, x + rng.range(-0.05, 0.05), k * TALL, z + LONG / 2, Math.PI / 2, rng.pick(PAINTS), true);
  }
};

/** A ship-to-shore crane: a portal on the quay with a boom out over the water. */
const crane = (kit: Kit, x: number, z: number, color: string): void => {
  const { sets, shapes } = kit;
  const s = sets.shell.frame(x, 0, z);
  const top = 17;
  for (const sx of [-5, 5]) {
    for (const sz of [-4, 4]) {
      s.link(shapes.box, color, sx, 0.8, sz, sx, top, sz, 0.55);
      s.part(shapes.box, '#24272b', sx, 0.45, sz, 2.4, 0.7, 0.7);
    }
    s.link(shapes.box, color, sx, 6.5, -4, sx, 6.5, 4, 0.45);
    s.link(shapes.box, color, sx, 6.7, -4, sx, top - 0.4, 4, 0.25);
    s.link(shapes.box, color, sx, top, -4, 0, top + 7, 2, 0.3);
    s.link(shapes.box, color, sx, top, 4, 0, top + 7, 2, 0.3);
  }
  for (const sz of [-4, 4]) s.link(shapes.box, color, -5, top, sz, 5, top, sz, 0.5);
  // Boom, trolley, cab and the stays that hold it all.
  for (const sx of [-1.1, 1.1]) s.link(shapes.box, color, sx, top + 0.5, -13, sx, top + 0.5, 28, 0.45);
  for (let k = -12; k <= 28; k += 4) s.link(shapes.box, color, -1.1, top + 0.5, k, 1.1, top + 0.5, k, 0.22);
  for (const end of [-12, 14, 27]) s.link(shapes.rod, '#3a3e44', 0, top + 7, 2, 0, top + 0.7, end, 0.09);
  s.part(shapes.box, '#e8e4da', 0, top + 2, -9, 3, 2.4, 5);
  s.part(shapes.box, '#30343b', 0, top - 0.6, 15, 2.4, 0.9, 2.2);
  s.part(shapes.box, '#dfe6ea', 1.8, top - 1.6, 11, 1.4, 1.8, 1.8);
  for (const sx of [-0.8, 0.8]) s.link(shapes.rod, '#22262a', sx, top - 1, 15, sx, 9, 15, 0.04);
  s.part(shapes.box, '#d9a531', 0, 8.9, 15, LONG, 0.35, 2.2);
};

/** A container ship along the quay, bow towards +x. */
const ship = (kit: Kit, x: number, z: number): void => {
  const { sets, shapes, rng } = kit;
  const s = sets.shell.frame(x, -2.2, z);
  const half = 27;
  const beam = 5;
  const hull = '#1c2f45';
  s.part(shapes.box, hull, 0, 3.4, 0, half * 2, 4.4, beam * 2);
  s.part(shapes.box, '#7c2b22', 0, 0.9, 0, half * 2 + 0.05, 1, beam * 2 + 0.05);
  s.part(shapes.box, '#d8d5cc', 0, 5.65, -beam + 0.06, half * 2, 0.12, 0.16);
  // A white band, plates of a slightly different blue where it was repaired, and ports along the crew deck.
  s.part(shapes.box, '#e2ded3', 0, 4.7, -beam - 0.04, half * 2, 0.34, 0.12);
  for (let i = 0; i < 9; i++) s.part(shapes.box, rng.pick(['#243b55', '#17283b', '#2a3f56']), -half + 4 + i * 6, rng.range(2.3, 3.3), -beam - 0.03, rng.range(2.4, 5), 1.4, 0.1);
  // The bow: two flared sides that meet, and its deck.
  s.quad(hull, [half, 0.4, -beam, half + 7, 0.4, 0, half + 9, 6.6, 0, half, 5.6, -beam]);
  s.quad(hull, [half + 7, 0.4, 0, half, 0.4, -beam, half, 5.6, -beam, half + 9, 6.6, 0]);
  s.triangle('#4a5057', [half, 5.6, -beam, half, 5.6, beam, half + 9, 6.6, 0]);
  // Bridge and funnel near the stern.
  s.part(shapes.box, '#e9e6dd', -half + 5.5, 9.6, 0, 5, 8, beam * 1.7);
  s.part(shapes.box, '#e9e6dd', -half + 5.8, 13.2, 0, 4, 1.6, beam * 2.3);
  s.part(shapes.box, '#1a2228', -half + 7.85, 13.3, 0, 0.06, 0.8, beam * 2.1);
  for (let deck = 0; deck < 4; deck++)
    for (let i = 0; i < 5; i++) s.part(shapes.box, '#27323a', -half + 3.8 + i * 0.85, 7 + deck * 1.5, -beam * 0.85 - 0.02, 0.4, 0.45, 0.05);
  s.part(shapes.box, '#c4472a', -half + 1.6, 9.2, 0, 1.8, 6, 2.4);
  // Cargo in bays, uneven as it is half unloaded.
  for (let bay = 0; bay < 6; bay++) {
    const high = rng.int(1, 4);
    for (let row = 0; row < 3; row++) for (let k = 0; k < Math.max(1, high - (row === 0 ? rng.int(0, 2) : 0)); k++) container(kit, x - half + 12.5 + bay * 6.6, 3.5 + k * TALL, z - 3 + row * 2.9, 0, rng.pick(PAINTS), false);
  }
};

/** A quay shed of corrugated sheet with roller doors, long side to the track. */
const shed = (kit: Kit, x: number, z: number, length: number, color: string, lit: boolean): void => {
  const { sets, shapes } = kit;
  const s = sets.shell.frame(x, 0, z);
  const depth = 9;
  const eaves = 5.4;
  s.part(shapes.box, '#6f6a62', 0, 0.5, 0, length, 1, depth);
  s.part(shapes.box, '#6d3829', 0, eaves / 2 + 0.5, 0, length, eaves - 1, depth - 0.06);
  folds(s, color, 1, Math.floor(length / 0.7), 0.7, 0.52, 1, eaves, depth / 2 + 0.05);
  for (const side of [-1, 1]) {
    s.part(shapes.box, '#54585d', 0, eaves + 0.95, (side * depth) / 4, length + 0.6, 0.12, depth / 2 + 0.55, side * 0.38);
    s.triangle(color, side > 0 ? [length / 2, eaves, depth / 2, length / 2, eaves, -depth / 2, length / 2, eaves + 1.85, 0] : [-length / 2, eaves, -depth / 2, -length / 2, eaves, depth / 2, -length / 2, eaves + 1.85, 0]);
  }
  const bays = Math.floor(length / 7);
  for (let i = 0; i < bays; i++) {
    const at = (i - (bays - 1) / 2) * 7;
    s.part(shapes.box, '#3c4349', at, 1.9, depth / 2 + 0.12, 4, 3.8, 0.16);
    for (let k = 0; k < 9; k++) s.part(shapes.box, i % 3 ? '#a9aca9' : '#c98a2b', at, 0.24 + k * 0.4, depth / 2 + 0.24, 3.6, 0.33, 0.08);
    sets.glow.frame(x, 0, z).part(shapes.box, new THREE.Color('#ffd9a0').multiplyScalar(lit ? 2.4 : 0.7), at, 4.35, depth / 2 + 0.3, 0.5, 0.12, 0.2);
  }
  sign(sets.signs, bannerRect('venue'), x, 4.85, z + depth / 2 + 0.2, 0, 1, 4.6, 0.7);
};

export const harbour = (kit: Kit, root: THREE.Object3D): VenueLife => {
  const { site, sets, shapes, rng } = kit;
  const { bounds } = site;
  const rect = venueRect(kit, 5.5);
  const lit = site.time === 'dusk' || site.time === 'night';
  const edge = bounds.z1 + QUAY;
  const middle = (rect.x0 + rect.x1) / 2;
  const water = openWater(root, edge, -1.7);

  // The quay: an apron of concrete slabs to a coping stone, and the wall below it.
  for (let x = -90; x < 90; x += 6) {
    const grey = new THREE.Color('#8b8980').multiplyScalar(rng.range(0.88, 1.06));
    sets.shell.frame(x + 3, 0, (bounds.z1 + edge) / 2);
    sets.shell.part(shapes.box, grey, 0, -0.14, 0, 5.96, 0.3, edge - bounds.z1 + 0.6);
    sets.shell.frame(x + 3, 0, edge);
    sets.shell.part(shapes.box, '#6b6962', 0, -1.6, 0.1, 6, 3, 0.5);
    sets.shell.part(shapes.box, x % 12 ? '#d6a92c' : '#b9b5a8', 0, 0.1, 0.1, 5.96, 0.2, 0.5);
    // Bollards and the tyres that keep ships off the wall.
    sets.gloss.frame(x + 3, 0.2, edge - 0.6);
    sets.gloss.part(shapes.taper, '#25282c', 0, 0.18, 0, 0.17, 0.4, 0.17);
    sets.gloss.part(shapes.wheel, '#25282c', 0, 0.4, 0, 0.23, 0.1, 0.23);
  }
  // Crane rails along the edge.
  for (const z of [edge - 1.4, edge - 5.4]) sets.metal.frame().link(shapes.box, '#77706a', -90, 0.03, z, 90, 0.03, z, 0.07, 0.05);
  crane(kit, rect.x0 - 8, edge - 3.4, '#c2482a');
  crane(kit, rect.x1 + 16, edge - 3.4, '#2a5f8f');
  ship(kit, middle + 6, edge + 7);

  // The stacks that wall the yard in on both sides, one row ribbed and near, one behind it.
  for (const side of [-1, 1]) {
    const x = side < 0 ? rect.x0 - 2.2 : rect.x1 + 2.2;
    stackRow(kit, x, rect.z0 - 5, rect.z1 - 3, 3);
    stackRow(kit, x + side * 3, rect.z0 - 8, rect.z1 - 5, 4);
  }
  shed(kit, middle, rect.z0 - 9.5, 56, '#9b523c', lit);

  // Yellow bay lines of the container yard, worn, wherever the club has left the ground free.
  for (let x = rect.x0 + 1; x < rect.x1; x += 3.1)
    for (let z = rect.z0 + 1; z < rect.z1; z += 0.8) {
      if (site.clearance(x, z) < 0.6 || !freeSpot(site, x, z, 0.5) || rng.next() < 0.14) continue;
      sets.paint.frame(x, site.height(x, z) + 0.003, z).quad('#b08c2c', [0.035, 0, -0.36, -0.035, 0, -0.36, -0.035, 0, 0.36, 0.035, 0, 0.36]);
    }

  const taken: [number, number, number][] = [];
  // Yard lights on tall poles.
  for (const [x, z] of [[rect.x0 + 0.8, rect.z1 - 0.8], [rect.x1 - 0.8, rect.z1 - 0.8], [rect.x0 + 0.8, rect.z0 + 0.8], [rect.x1 - 0.8, rect.z0 + 0.8]] as const) {
    if (!freeSpot(site, x, z, 0.4)) continue;
    taken.push([x, z, 0.6]);
    const yaw = Math.atan2(middle - x, (rect.z0 + rect.z1) / 2 - z);
    sets.shell.frame(x, 0, z, yaw).link(shapes.taper, '#8d9297', 0, 0, 0, 0, 9, 0, 0.12);
    sets.shell.part(shapes.box, '#3a3e44', 0, 9, 0.25, 1.5, 0.16, 0.5);
    sets.glow.frame(x, 0, z, yaw);
    for (const lx of [-0.45, 0.45]) sets.glow.part(shapes.box, new THREE.Color('#ffe2b0').multiplyScalar(lit ? 5 : 0.9), lx, 8.9, 0.3, 0.55, 0.04, 0.34);
  }
  paddock(kit, rect, 4, taken);
  crowd(kit, rect, 12, taken);
  dressing(kit, rect, false);
  for (const [x, z] of spots(kit, rect, 12, 0.6, taken)) crate(kit, x, site.height(x, z), z, rng.range(0, 3), rng.range(0.5, 0.8));
  for (const [x, z] of spots(kit, rect, 10, 0.55, taken)) tyreStack(kit, x, site.height(x, z), z, rng.int(2, 3), rng.pick(BRIGHT));
  for (const [x, z] of spots(kit, rect, 14, 0.3, taken)) trackCone(kit, x, site.height(x, z), z);

  // The far shore and the rest of the port, pale in the haze.
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2;
    const r = rng.range(62, 84);
    const h = rng.range(3, 9);
    const w = rng.range(7, 15);
    sets.shell.frame(middle + Math.cos(a) * r, -1.5, 12 + Math.sin(a) * r, Math.PI / 2 - a);
    sets.shell.part(shapes.box, rng.pick(['#5d666d', '#6a6f70', '#74706a', '#566069']), 0, h / 2, 0, w, h, 5);
    if (i % 9 === 4) sets.shell.part(shapes.taper, '#7d7f80', w * 0.3, h + 5, 0, 0.8, 10, 0.8);
  }
  return { update: water, dispose: () => undefined };
};
