import { IN_SIGHT } from './sight';
import type { Hides } from './sight';
import type { Barrier, Ground, Rng } from '@/shared';
import type { Clearance } from './clearance';
import { isInfield } from './mirror';
import type { CenterLine, Rect, TrackDef, VenueStyle } from './types';
import { groundsAround } from './venue';

/** Something the club has put down beside the track. All but the tents stop a car. */
export interface Furniture {
  readonly kind: 'tent' | 'bale' | 'tyres' | 'crate' | 'pot' | 'rocks' | 'podium' | 'judges';
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  /** Its size in metres; for tyres, how many lie on top of each other. */
  readonly size: number;
  /** Ground it needs for itself, m. */
  readonly room: number;
}

interface Batch {
  readonly kind: Furniture['kind'];
  readonly count: number;
  readonly room: number;
  readonly size: readonly [number, number];
}

const STOCK: Readonly<Record<VenueStyle, readonly Batch[]>> = {
  claypark: [
    { kind: 'tent', count: 4, room: 2.3, size: [1, 1] },
    { kind: 'bale', count: 14, room: 0.75, size: [1, 1] },
    { kind: 'tyres', count: 6, room: 0.55, size: [2, 4] },
    { kind: 'crate', count: 8, room: 0.6, size: [0.4, 0.65] },
  ],
  hall: [{ kind: 'crate', count: 10, room: 0.5, size: [0.35, 0.6] }],
  backyard: [{ kind: 'pot', count: 16, room: 0.55, size: [0.2, 0.42] }],
  beach: [
    { kind: 'rocks', count: 14, room: 0.9, size: [0.25, 0.55] },
    { kind: 'tyres', count: 6, room: 0.55, size: [2, 4] },
  ],
  floodlit: [
    { kind: 'tent', count: 3, room: 2.3, size: [1, 1] },
    { kind: 'tyres', count: 10, room: 0.55, size: [2, 4] },
  ],
  pitch: [
    { kind: 'tent', count: 4, room: 2.3, size: [1, 1] },
    { kind: 'tyres', count: 6, room: 0.55, size: [2, 3] },
    { kind: 'crate', count: 6, room: 0.6, size: [0.4, 0.6] },
  ],
  winter: [
    { kind: 'tent', count: 3, room: 2.3, size: [1, 1] },
    { kind: 'bale', count: 8, room: 0.75, size: [1, 1] },
    { kind: 'tyres', count: 6, room: 0.55, size: [2, 4] },
    { kind: 'crate', count: 5, room: 0.6, size: [0.4, 0.6] },
  ],
  arena: [
    { kind: 'tyres', count: 8, room: 0.55, size: [2, 3] },
    { kind: 'crate', count: 8, room: 0.6, size: [0.4, 0.65] },
  ],
  rooftop: [
    { kind: 'tent', count: 3, room: 2.3, size: [1, 1] },
    { kind: 'crate', count: 7, room: 0.6, size: [0.4, 0.65] },
    { kind: 'tyres', count: 9, room: 0.55, size: [2, 4] },
  ],
  fair: [
    { kind: 'bale', count: 16, room: 0.75, size: [1, 1] },
    { kind: 'tyres', count: 8, room: 0.55, size: [2, 4] },
    { kind: 'tent', count: 2, room: 2.3, size: [1, 1] },
  ],
  harbour: [
    { kind: 'tent', count: 4, room: 2.3, size: [1, 1] },
    { kind: 'crate', count: 12, room: 0.6, size: [0.5, 0.8] },
    { kind: 'tyres', count: 10, room: 0.55, size: [2, 4] },
  ],
};

/** Height of one tyre lying flat, m. */
export const TYRE = 0.18;

/** The steps of the podium for first, second and third, seen from the front: how far to the right they stand and how high, m. */
export const PODIUM_STEPS = [{ right: 0, rise: 0.46 }, { right: -0.88, rise: 0.31 }, { right: 0.88, rise: 0.19 }] as const;
export const PODIUM = { wide: 2.64, deep: 0.9, wall: 2.62 } as const;
const PODIUM_ROOM = 1.5;
/** The table of the judges and the people behind it, m. */
export const PANEL = { wide: 2.6, deep: 0.62, high: 0.76, seats: 0.62 } as const;
/** Metres in front of the podium that stay free, for the picture. */
const PODIUM_VIEW = 2.4;

interface Around {
  readonly def: TrackDef;
  readonly center: CenterLine;
  readonly core: Rect;
  /** The ground a car can get to. */
  readonly reach: Rect;
  readonly clearance: Clearance;
  readonly hides: Hides;
  readonly marshals: readonly { readonly x: number; readonly z: number }[];
  readonly boxes: readonly { readonly x: number; readonly z: number }[];
  readonly startS: number;
  readonly ground: Ground;
}

/** The free, level spot nearest to the finish that has a view of the track and leaves the drivers theirs: outside the lap, away from the pit tables. */
const podiumSpot = ({ def, center, reach, clearance, hides, marshals, boxes, startS, ground }: Around, others: readonly Furniture[]): Furniture | null => {
  const probe = { s: 0, offset: 0, distance: 0 };
  const point = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  center.at(startS, point);
  const { x: fx, z: fz } = point;
  const room = PODIUM_ROOM;
  let best: Furniture | null = null;
  let least = Infinity;
  let hidden = Infinity;
  for (let x = reach.x0 + room + 0.1; x < reach.x1 - room - 0.1; x += 0.4)
    for (let z = reach.z0 + room + 0.1; z < reach.z1 - room - 0.1; z += 0.4) {
      const far = Math.hypot(x - fx, z - fz);
      if ((far >= least && hidden <= IN_SIGHT) || clearance(x, z) <= room + 0.1) continue;
      if (Math.hypot(x - def.stand.x, z - def.stand.z) <= 4.4 + room) continue;
      if (marshals.some((m) => Math.hypot(x - m.x, z - m.z) < 0.5 + room) || boxes.some((b) => Math.hypot(x - b.x, z - b.z) < 3.4 + room)) continue;
      center.project(x, z, probe);
      if (isInfield(def, probe.offset)) continue;
      center.at(probe.s, point);
      const yaw = Math.atan2(point.x - x, point.z - z);
      const vx = x + Math.sin(yaw) * PODIUM_VIEW;
      const vz = z + Math.cos(yaw) * PODIUM_VIEW;
      if (others.some((f) => Math.hypot(x - f.x, z - f.z) < f.room + room || Math.hypot(vx - f.x, vz - f.z) < f.room + 1)) continue;
      const level = ground.heightAt(x, z);
      if ([-1, 1].some((i) => [-1, 1].some((j) => Math.abs(ground.heightAt(x + i, z + j) - level) > 0.12))) continue;
      // Its wall is as high as a van: it goes where it hides nothing, or else where it hides the least.
      const cover = Math.max(IN_SIGHT, hides(x, z, PODIUM.wide / 2, PODIUM.wall));
      if (cover > hidden || (cover === hidden && far >= least)) continue;
      hidden = cover;
      least = far;
      best = { kind: 'podium', x, z, yaw, room, size: 1 };
    }
  return best;
};

/** Puts the club's things on free ground: off the track, out of the marshals' feet and clear of the drivers' stand. */
export const furnish = (around: Around, rng: Rng): Furniture[] => {
  const { def, center, core, reach, clearance, marshals } = around;
  const out: Furniture[] = (def.judges ?? []).map((j) => ({ kind: 'judges', ...j, room: 1.9, size: 1 }));
  const probe = { s: 0, offset: 0, distance: 0 };
  const point = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  // The hall keeps its crates off the walls, where the wall bars are.
  const inner = def.venue === 'hall' ? groundsAround(core, def.stand, 4.1) : reach;
  for (const { kind, count, room, size } of STOCK[def.venue]) {
    let placed = 0;
    for (let tries = 0; tries < count * 80 && placed < count; tries++) {
      const x = rng.range(Math.max(inner.x0, reach.x0) + room, Math.min(inner.x1, reach.x1) - room);
      const z = rng.range(Math.max(inner.z0, reach.z0) + room, Math.min(inner.z1, reach.z1) - room);
      if (out.some((f) => Math.hypot(x - f.x, z - f.z) < f.room + room)) continue;
      if (Math.hypot(x - def.stand.x, z - def.stand.z) <= 4 + room || clearance(x, z) <= room) continue;
      if (marshals.some((m) => Math.hypot(x - m.x, z - m.z) < 0.5 + room)) continue;
      center.project(x, z, probe);
      if (kind === 'tent' && isInfield(def, probe.offset)) continue;
      center.at(probe.s, point);
      const facing = Math.atan2(point.x - x, point.z - z);
      const yaw = kind === 'tent' ? Math.round(facing / (Math.PI / 2)) * (Math.PI / 2) : kind === 'bale' ? facing + Math.PI / 2 : rng.range(0, 3);
      const [low, high] = size;
      out.push({ kind, x, z, yaw, room, size: kind === 'tyres' ? Math.floor(rng.range(low, high)) : rng.range(low, high) });
      placed++;
    }
  }
  const podium = podiumSpot(around, out);
  if (podium) out.push(podium);
  return out;
};

/** What a car runs into: the outline of each thing on the ground. */
export const outlines = (furniture: readonly Furniture[], ground: Ground): Barrier[] => {
  const walls: Barrier[] = [];
  const ring = (f: Furniture, corners: readonly (readonly [number, number])[], height: number): void => {
    const c = Math.cos(f.yaw);
    const s = Math.sin(f.yaw);
    const top = ground.heightAt(f.x, f.z) + height;
    corners.forEach(([ax, az], i) => {
      const [bx, bz] = corners[(i + 1) % corners.length] as readonly [number, number];
      walls.push({ ax: f.x + ax * c + az * s, az: f.z - ax * s + az * c, bx: f.x + bx * c + bz * s, bz: f.z - bx * s + bz * c, top });
    });
  };
  const box = (f: Furniture, wide: number, deep: number, height: number): void =>
    ring(f, [[-wide / 2, -deep / 2], [wide / 2, -deep / 2], [wide / 2, deep / 2], [-wide / 2, deep / 2]], height);
  const round = (f: Furniture, radius: number, height: number): void =>
    ring(f, Array.from({ length: 6 }, (_, i) => [Math.sin((i * Math.PI) / 3) * radius, Math.cos((i * Math.PI) / 3) * radius] as const), height);
  for (const f of furniture) {
    if (f.kind === 'bale') box(f, 0.95, 0.46, 0.4);
    else if (f.kind === 'crate') box(f, f.size, f.size * 0.7, f.size * 0.6);
    else if (f.kind === 'tyres') round(f, 0.3, f.size * TYRE);
    else if (f.kind === 'pot') round(f, f.size * 0.5, f.size);
    else if (f.kind === 'podium') box(f, PODIUM.wide, PODIUM.deep, PODIUM_STEPS[0].rise);
    else if (f.kind === 'judges') ring(f, [[-PANEL.wide / 2, -1], [PANEL.wide / 2, -1], [PANEL.wide / 2, PANEL.deep / 2], [-PANEL.wide / 2, PANEL.deep / 2]], PANEL.high);
    else if (f.kind === 'rocks') round(f, f.size, f.size * 0.7);
  }
  return walls;
};

/** Where the podium of a track stands and where the first three stand on it, winner first. Null without one. */
export const podiumOf = (track: { readonly furniture: readonly Furniture[]; readonly ground: Ground }) => {
  const f = track.furniture.find((o) => o.kind === 'podium');
  if (!f) return null;
  const y = track.ground.heightAt(f.x, f.z);
  const c = Math.cos(f.yaw);
  const s = Math.sin(f.yaw);
  return { x: f.x, y, z: f.z, yaw: f.yaw, steps: PODIUM_STEPS.map(({ right, rise }) => ({ x: f.x + right * c, y: y + rise, z: f.z - right * s })) };
};
