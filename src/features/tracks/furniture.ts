import type { Barrier, Ground, Rng } from '@/shared';
import type { Clearance } from './clearance';
import type { CenterLine, Rect, TrackDef, VenueStyle } from './types';
import { groundsAround } from './venue';

/** Something the club has put down beside the track. All but the tents stop a car. */
export interface Furniture {
  readonly kind: 'tent' | 'bale' | 'tyres' | 'crate' | 'pot' | 'rocks';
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
  harbour: [
    { kind: 'tent', count: 4, room: 2.3, size: [1, 1] },
    { kind: 'crate', count: 12, room: 0.6, size: [0.5, 0.8] },
    { kind: 'tyres', count: 10, room: 0.55, size: [2, 4] },
  ],
};

/** Height of one tyre lying flat, m. */
export const TYRE = 0.18;

interface Around {
  readonly def: TrackDef;
  readonly center: CenterLine;
  readonly core: Rect;
  /** The ground a car can get to. */
  readonly reach: Rect;
  readonly clearance: Clearance;
  readonly marshals: readonly { readonly x: number; readonly z: number }[];
}

/** Puts the club's things on free ground: off the track, out of the marshals' feet and clear of the drivers' stand. */
export const furnish = ({ def, center, core, reach, clearance, marshals }: Around, rng: Rng): Furniture[] => {
  const out: Furniture[] = [];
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
      // Laps run clockwise, so the infield is always on the right.
      if (kind === 'tent' && probe.offset < 0) continue;
      center.at(probe.s, point);
      const facing = Math.atan2(point.x - x, point.z - z);
      const yaw = kind === 'tent' ? Math.round(facing / (Math.PI / 2)) * (Math.PI / 2) : kind === 'bale' ? facing + Math.PI / 2 : rng.range(0, 3);
      const [low, high] = size;
      out.push({ kind, x, z, yaw, room, size: kind === 'tyres' ? Math.floor(rng.range(low, high)) : rng.range(low, high) });
      placed++;
    }
  }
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
    else if (f.kind === 'rocks') round(f, f.size, f.size * 0.7);
  }
  return walls;
};
