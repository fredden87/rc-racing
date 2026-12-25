import { bannerRect, plateRect, sign, stencil, stencilRect } from './atlas';
import type { Builder, Spot } from './kit';
import { freeSpot, linePoint, projection } from './kit';
import { EDGE_GAP, PIT_WIDTH } from '../clearance';
import { IN_SIGHT, standEyes } from '../sight';
import { postBoard } from '../posts';
import { chair, figure, randomLook } from './people';
import { bannerStand, pitTable, trackCone } from './props';
import type { Kit } from './props';

/** A painted line that follows the ground through the given plan points. */
const ribbon = (
  b: Builder,
  color: string,
  points: readonly (readonly [number, number])[],
  width: number,
  height: (x: number, z: number) => number,
  lift = 0.008,
): void => {
  b.frame();
  for (let i = 1; i < points.length; i++) {
    const [px, pz] = points[i - 1] as readonly [number, number];
    const [qx, qz] = points[i] as readonly [number, number];
    const l = Math.hypot(qx - px, qz - pz);
    if (l < 1e-4) continue;
    const rx = (-(qz - pz) / l) * (width / 2);
    const rz = ((qx - px) / l) * (width / 2);
    const c = (x: number, z: number): number[] => [x, height(x, z) + lift, z];
    b.quad(color, [...c(px - rx, pz - rz), ...c(px + rx, pz + rz), ...c(qx + rx, qz + rz), ...c(qx - rx, qz - rz)]);
  }
};

const between = (ax: number, az: number, bx: number, bz: number): [number, number][] => {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.12));
  return Array.from({ length: n + 1 }, (_, i) => [ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n]);
};

const scratch = linePoint();
/** Half the lane width at distance s. */
const widthAt = (k: Kit, s: number): number => k.site.track.center.at(s, scratch).half;

/** Is the distance s inside the pit stretch? */
const inPitRun = (k: Kit, s: number): boolean => Math.abs(k.site.track.pit.laneOffset(s)) > 0.3;

/** On snow lines and numbers are sprayed on with dye: white would not show. */
const lineColor = (k: Kit): string => (k.site.track.def.surface === 'snow' ? '#1f56b0' : '#f4f2ea');

/** Start line, numbered grid boxes, timing loop, gantry and race control. */
export const startArea = (k: Kit): void => {
  const { site, sets, shapes, rng } = k;
  const { track } = site;
  const pitSide = track.pit.side;
  const h = site.height;

  const line = lineColor(k);

  const across = (s: number): [number, number][] => {
    const wide = site.beside(s, 0);
    const reach = widthAt(k, s);
    return between(wide.x + wide.tz * reach, wide.z - wide.tx * reach, wide.x - wide.tz * reach, wide.z + wide.tx * reach);
  };
  ribbon(sets.paint, line, across(track.startS), 0.05, h);
  ribbon(sets.paint, '#101012', across(track.startS - 0.16), 0.022, h);

  // Nobody lines up for the boulders.
  if (!track.course) track.grid.forEach((slot, i) => {
    const fx = Math.sin(slot.yaw);
    const fz = Math.cos(slot.yaw);
    const at = (side: number, along: number): [number, number] => [slot.x + fz * side + fx * along, slot.z - fx * side + fz * along];
    const front = 0.27;
    ribbon(sets.paint, line, between(...at(0.18, front), ...at(-0.18, front)), 0.022, h);
    for (const side of [0.18, -0.18]) ribbon(sets.paint, line, between(...at(side, front), ...at(side, -0.08)), 0.022, h);
    const [nx, nz] = at(0, -0.36);
    stencil(sets.stencils, stencilRect(i + 1), nx, nz, fx, fz, 0.17, 0.19, h, line);
  });

  if (track.def.strip) {
    // The paint between the lanes, and a chequered finish.
    const middle = (from: number, to: number): [number, number][] => between(...[from, to].flatMap((d) => { const p = site.beside(track.startS + d, 0); return [p.x, p.z]; }) as [number, number, number, number]);
    ribbon(sets.paint, line, middle(-1, track.def.strip + 14), 0.05, h);
    const cells = Math.round((widthAt(k, track.startS) * 2) / 0.125);
    for (const row of [0, 1])
      for (let i = 0; i < cells; i++) {
        const p = site.beside(track.startS + track.def.strip + row * 0.125, widthAt(k, track.startS) - (i + 0.5) * 0.125);
        ribbon(sets.paint, (i + row) % 2 === 0 ? line : '#101012', [[p.x, p.z], [p.x + p.tx * 0.125, p.z + p.tz * 0.125]], 0.125, h);
      }
  }

  // The gantry hangs over the track from one mast on the far side: a second leg would stand right before the drivers' eyes.
  const reach = widthAt(k, track.startS);
  const a = site.beside(track.startS, pitSide * reach);
  const b = site.beside(track.startS, -pitSide * (reach + 0.5));
  const anchor = site.beside(track.startS, -pitSide * (reach + 1.5));
  // Higher than the eyes on the drivers' stand, so it can never come between them and a car.
  const eyes = standEyes(track).y;
  const deck = Math.max(a.y + 2.6, b.y + 2.6, eyes + 0.15);
  sets.metal.frame();
  sets.metal.link(shapes.rod, '#aeb3ba', b.x, b.y, b.z, b.x, deck + 0.9, b.z, 0.034);
  // Stays: from the top of the mast to the arm, and down behind it to a weight on the ground.
  sets.metal.link(shapes.rod, '#c5cad0', b.x, deck + 0.88, b.z, (a.x + b.x) / 2, deck + 0.32, (a.z + b.z) / 2, 0.012);
  sets.metal.link(shapes.rod, '#c5cad0', b.x, deck + 0.88, b.z, anchor.x, anchor.y + 0.1, anchor.z, 0.012);
  sets.metal.part(shapes.box, '#3a3d44', b.x, b.y + 0.03, b.z, 0.4, 0.06, 0.4);
  sets.metal.part(shapes.box, '#3a3d44', anchor.x, anchor.y + 0.08, anchor.z, 0.34, 0.16, 0.34);
  for (const rise of [0, 0.32]) sets.metal.link(shapes.rod, '#aeb3ba', a.x, deck + rise, a.z, b.x, deck + rise, b.z, 0.028);
  const braces = 9;
  for (let i = 0; i < braces; i++) {
    const t0 = i / braces;
    const t1 = (i + 1) / braces;
    const low = i % 2 === 0;
    sets.metal.link(shapes.rod, '#c5cad0', a.x + (b.x - a.x) * t0, deck + (low ? 0 : 0.32), a.z + (b.z - a.z) * t0, a.x + (b.x - a.x) * t1, deck + (low ? 0.32 : 0), a.z + (b.z - a.z) * t1, 0.014);
  }
  const mid = site.beside(track.startS, 0);
  for (const dir of [1, -1]) sign(sets.signs, bannerRect('tenths'), mid.x + mid.tx * 0.04 * dir, deck + 0.16, mid.z + mid.tz * 0.04 * dir, mid.tx * dir, mid.tz * dir, 1.5, 0.34);

  // Race control: table, laptop, two speakers and the timekeeper, beside the line.
  let placed: { spot: Spot; side: number; hidden: number } | null = null;
  for (const shift of [0.9, -1.4, 2.2, -2.8, 3.6, -4.2, 5]) {
    for (const side of [-pitSide, pitSide]) {
      const s = track.startS + shift;
      const offset = widthAt(k, s) + 1.15 + (side === pitSide && inPitRun(k, s) ? PIT_WIDTH + 0.5 : 0);
      const spot = site.beside(s, side * offset);
      if (!freeSpot(site, spot.x, spot.z, 0.75)) continue;
      // The first place that is out of the drivers' sight, or else the one that hides least from them.
      const hidden = Math.max(IN_SIGHT, site.hides(spot.x, spot.z, 1, 1.65));
      if (!placed || hidden < placed.hidden) placed = { spot, side, hidden };
    }
  }
  if (placed) {
    const { spot, side } = placed;
    // Local +z looks at the track.
    const yaw = Math.atan2(-side * spot.tz, side * spot.tx);
    const y = spot.y;
    for (const set of [sets.matte, sets.gloss, sets.metal, sets.glow]) set.frame(spot.x, y, spot.z, yaw);
    sets.matte.part(shapes.box, '#20242b', 0, 0.74, 0, 1.25, 0.04, 0.6);
    for (const x of [-0.57, 0.57]) for (const z of [-0.25, 0.25]) sets.metal.link(shapes.rod, '#8f949b', x, 0, z, x, 0.73, z, 0.018);
    sets.metal.part(shapes.box, '#8d9299', 0.1, 0.775, -0.02, 0.34, 0.018, 0.24);
    sets.gloss.part(shapes.box, '#23262c', 0.1, 0.9, 0.11, 0.34, 0.23, 0.014, 0.25);
    sets.glow.part(shapes.box, '#3f7fa8', 0.1, 0.9, 0.1, 0.3, 0.19, 0.004, 0.25);
    for (const x of [-0.85, 0.85]) {
      sets.metal.link(shapes.rod, '#6f747b', x, 0, 0, x, 1.25, 0, 0.016);
      sets.gloss.part(shapes.box, '#15161a', x, 1.45, 0, 0.26, 0.4, 0.22);
      sets.matte.part(shapes.wheel, '#3b3e45', x, 1.39, 0.115, 0.09, 0.012, 0.09, Math.PI / 2);
      sets.metal.part(shapes.wheel, '#b9bec5', x, 1.56, 0.115, 0.035, 0.012, 0.035, Math.PI / 2);
    }
    sets.gloss.part(shapes.box, '#f26a1b', -0.32, 0.8, 0.05, 0.2, 0.08, 0.14);
    sign(sets.signs, bannerRect('control'), spot.x + Math.sin(yaw) * 0.315, y + 0.56, spot.z + Math.cos(yaw) * 0.315, Math.sin(yaw), Math.cos(yaw), 1.1, 0.27);
    const bx = spot.x - Math.sin(yaw) * 0.62;
    const bz = spot.z - Math.cos(yaw) * 0.62;
    chair(sets.matte, shapes, bx, y, bz, yaw, '#2d5f8f');
    figure(sets.matte, shapes, bx, y, bz, yaw, { ...randomLook(rng), cap: '#f26a1b' }, 'sit');
  }

  // Numbered marshal posts.
  track.marshals.forEach((m, i) => {
    const y = h(m.x, m.z);
    const at = site.beside(m.s, 0);
    const dx = at.x - m.x;
    const dz = at.z - m.z;
    const l = Math.hypot(dx, dz) || 1;
    const { x: px, z: pz } = postBoard(track, m);
    if (site.clearance(px, pz) < 0.15) return;
    sets.metal.frame();
    sets.metal.link(shapes.rod, '#9aa0a6', px, y, pz, px, y + 0.7, pz, 0.014);
    sign(sets.signs, plateRect(i + 1), px, y + 0.8, pz, dx / l, dz / l, 0.24, 0.24);
  });
};

/** Painted boxes, the pit wall and the tables behind it. */
export const pitLane = (k: Kit): void => {
  const { site, sets, shapes, rng } = k;
  const { track } = site;
  // Among the boulders nobody comes in for fuel.
  if (track.course) return;
  const { pit } = track;
  const side = pit.side;
  const length = track.center.length;
  const run = (((pit.exit - pit.entry) % length) + length) % length;
  const h = site.height;
  const outer = EDGE_GAP + PIT_WIDTH;

  const along = (from: number, to: number, offset: (s: number) => number): [number, number][] => {
    const out: [number, number][] = [];
    for (let d = from; d <= to; d += 0.3) {
      const s = pit.entry + d;
      const p = site.beside(s, side * (widthAt(k, s) + offset(s)));
      out.push([p.x, p.z]);
    }
    return out;
  };
  ribbon(sets.paint, '#e8bb2a', along(3, run - 3, () => EDGE_GAP + 0.09), 0.035, h);
  ribbon(sets.paint, '#e8bb2a', along(3, run - 3, () => outer - 0.1), 0.035, h);

  // Pit wall behind the lane's outer barrier.
  const step = 0.5;
  for (let d = 3; d < run - 3; d += step) {
    const s = pit.entry + d + step / 2;
    const p = site.beside(s, side * (widthAt(k, s) + outer + 0.14));
    sets.matte.frame(p.x, p.y, p.z, p.yaw);
    sets.matte.part(shapes.box, '#d9d6cb', 0, 0.12, 0, 0.07, 0.26, step + 0.03);
    sets.matte.part(shapes.box, Math.floor(d) % 2 === 0 ? '#f26a1b' : '#1d222b', 0, 0.27, 0, 0.1, 0.04, step + 0.03);
  }

  pit.boxes.forEach((box, i) => {
    const fx = Math.sin(box.yaw);
    const fz = Math.cos(box.yaw);
    const at = (across: number, ahead: number): [number, number] => [box.x + fz * across + fx * ahead, box.z - fx * across + fz * ahead];
    const corners = [at(0.3, 0.34), at(-0.3, 0.34), at(-0.3, -0.34), at(0.3, -0.34), at(0.3, 0.34)];
    for (let c = 1; c < corners.length; c++) ribbon(sets.paint, '#e8bb2a', between(...(corners[c - 1] as [number, number]), ...(corners[c] as [number, number])), 0.025, h);
    stencil(sets.stencils, stencilRect(i + 1), box.x, box.z, fx, fz, 0.26, 0.3, h, lineColor(k));

    const half = widthAt(k, box.s);
    // Towards the track, seen from behind the wall.
    const inward = (p: Spot): [number, number] => [-side * p.tz, side * p.tx];

    const board = site.beside(box.s, side * (half + outer + 0.14));
    const [nx, nz] = inward(board);
    sets.metal.frame();
    sets.metal.link(shapes.rod, '#9aa0a6', board.x, board.y + 0.26, board.z, board.x, board.y + 0.4, board.z, 0.012);
    for (const dir of [1, -1]) sign(sets.signs, plateRect(i + 1), board.x + nx * 0.01 * dir, board.y + 0.5, board.z + nz * 0.01 * dir, nx * dir, nz * dir, 0.22, 0.22);

    const table = site.beside(box.s - 0.1, side * (half + outer + 1.75));
    if (freeSpot(site, table.x, table.z, 0.7)) {
      const [tx, tz] = inward(table);
      pitTable(k, table.x, table.y, table.z, Math.atan2(tx, tz));
      if (rng.next() < 0.5) {
        const seat = site.beside(box.s + 0.75, side * (half + outer + 2.35));
        if (freeSpot(site, seat.x, seat.z, 0.4)) chair(sets.matte, shapes, seat.x, seat.y, seat.z, Math.atan2(tx, tz) + rng.range(-0.6, 0.6), rng.pick(['#2d5f8f', '#b32c22', '#3d6b46']));
      }
    }
  });

  // Cones show where the lane peels off and where it comes back.
  for (const d of [0.5, 1.3, 2.1, run - 2.1, run - 1.3, run - 0.5]) {
    const s = pit.entry + d;
    const share = Math.abs(pit.laneOffset(s)) / (widthAt(k, s) + EDGE_GAP + PIT_WIDTH * 0.52);
    const p = site.beside(s, side * (widthAt(k, s) + EDGE_GAP + PIT_WIDTH * share + 0.18));
    trackCone(k, p.x, p.y, p.z);
  }
  for (const d of [3.55, run - 3.55]) {
    const s = pit.entry + d;
    const p = site.beside(s, side * (widthAt(k, s) + EDGE_GAP));
    trackCone(k, p.x, p.y, p.z);
  }
  const lead = site.beside(pit.entry + 2.4, side * (widthAt(k, pit.entry + 2.4) + outer + 0.55));
  if (freeSpot(site, lead.x, lead.z, 0.5)) bannerStand(k, lead.x, lead.y, lead.z, -lead.tx, -lead.tz, 'pits', 1.1, 0.35);
};

/** The raised scaffold the drivers race from, at the track's `stand` position. */
export const driversStand = (k: Kit): void => {
  const { site, sets, shapes, rng } = k;
  const { stand } = site.track.def;
  const probe = projection();
  site.track.center.project(stand.x, stand.z, probe);
  const face = site.beside(probe.s, 0);
  const yaw = Math.atan2(face.x - stand.x, face.z - stand.z);
  const y = site.height(stand.x, stand.z);
  const top = stand.height;
  for (const set of [sets.matte, sets.gloss, sets.metal]) set.frame(stand.x, y, stand.z, yaw);
  const steel = '#9aa0a8';
  // Deck from just behind the operator's eye to the back; the camera looks out over the front rail.
  const front = -0.24;
  const back = -1.95;
  const half = 3.6;
  sets.matte.part(shapes.box, '#6d5539', 0, top - 0.04, (front + back) / 2, half * 2, 0.08, front - back);
  for (let x = -half + 0.2; x < half; x += 0.4) sets.matte.part(shapes.box, '#57432d', x, top + 0.002, (front + back) / 2, 0.015, 0.004, front - back);
  for (const x of [-3.5, -1.2, 1.2, 3.5]) for (const z of [front - 0.1, back + 0.1]) sets.metal.link(shapes.rod, steel, x, 0, z, x, top - 0.08, z, 0.035);
  for (const [x0, x1] of [[-3.5, -1.2], [1.2, 3.5]] as const) {
    sets.metal.link(shapes.rod, steel, x0, 0.1, back + 0.1, x1, top - 0.15, back + 0.1, 0.018);
    sets.metal.link(shapes.rod, steel, x1, 0.1, back + 0.1, x0, top - 0.15, back + 0.1, 0.018);
  }
  for (const rise of [0.55, 1]) {
    sets.metal.link(shapes.rod, steel, -half, top + rise, front, half, top + rise, front, 0.022);
    for (const x of [-half, half]) sets.metal.link(shapes.rod, steel, x, top + rise, front, x, top + rise, back + 0.6, 0.022);
    sets.metal.link(shapes.rod, steel, -half, top + rise, back, half - 1, top + rise, back, 0.022);
  }
  for (const x of [-half, -2.4, -1.2, 1.2, 2.4, half]) sets.metal.link(shapes.rod, steel, x, top, front, x, top + 1, front, 0.02);
  for (const x of [-half, half]) {
    sets.metal.link(shapes.rod, steel, x, top, front, x, top + 2.32, front, 0.03);
    sets.metal.link(shapes.rod, steel, x, top, back, x, top + 2.32, back, 0.03);
  }
  sets.gloss.part(shapes.box, '#f1ede2', 0, top + 2.38, -0.98, half * 2 + 0.4, 0.05, 2.15, -0.045);
  sets.gloss.part(shapes.box, '#f26a1b', 0, top + 2.33, 0.11, half * 2 + 0.4, 0.12, 0.03);
  // Stairs at the left end, climbing from behind.
  const steps = Math.round(top / 0.22);
  for (let i = 0; i < steps; i++) {
    const rise = (top * (i + 1)) / (steps + 1);
    sets.matte.part(shapes.box, '#57432d', half + 0.45, rise, back - 1.6 + i * 0.24, 0.8, 0.04, 0.27);
  }
  sets.metal.link(shapes.rod, steel, half + 0.86, 0, back - 1.7, half + 0.86, top, back - 1.6 + steps * 0.24, 0.02);
  sets.matte.part(shapes.box, '#1a1d23', 0, top - 0.25, front + 0.01, half * 2, 0.36, 0.02);

  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const world = (x: number, z: number): [number, number] => [stand.x + fz * x + fx * z, stand.z - fx * x + fz * z];
  // The player's own place in the middle stays empty: that is where the camera is.
  [2.25, 1.5, 0.75, -0.75, -1.5, -2.25].forEach((x, i) => {
    const [px, pz] = world(x + rng.range(-0.04, 0.04), -0.62 + rng.range(-0.05, 0.03));
    figure(sets.matte, shapes, px, y + top, pz, yaw + rng.range(-0.14, 0.14), randomLook(rng), 'drive', rng.range(0.96, 1.02));
    const [nx, nz] = world(x, front + 0.03);
    sign(sets.signs, plateRect(i + 1), nx, y + top - 0.25, nz, fx, fz, 0.26, 0.26);
  });
  const [bx, bz] = world(0, front + 0.03);
  sign(sets.signs, bannerRect('stand'), bx, y + top - 0.25, bz, fx, fz, 1.1, 0.27);
  for (const x of [-3.05, 3.05]) {
    const [px, pz] = world(x, front + 0.03);
    sign(sets.signs, bannerRect('venue'), px, y + top - 0.25, pz, fx, fz, 1.0, 0.25);
  }
};
