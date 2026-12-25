/** The layouts the player has drawn. Those without faults join the tracks that can be raced. */
import type { DesignPoint, ObstacleKind, Survey, TrackDesign } from '@/features/tracks';
import { DESIGN_LIMITS, drawLayout, setOwnTracks, survey, TRACKS } from '@/features/tracks';
import { SHEET } from './edit';

export const MOST_LAYOUTS = 12;
export const NAME_LENGTH = 18;
export const OBSTACLES: readonly { readonly kind: ObstacleKind; readonly name: string }[] = [
  { kind: 'tabletop', name: 'Tabletop' },
  { kind: 'double', name: 'Double' },
  { kind: 'kicker', name: 'Kicker' },
  { kind: 'rollers', name: 'Rollers' },
];

export interface LayoutStore {
  readonly designs: readonly TrackDesign[];
  readonly full: boolean;
  survey(design: TrackDesign): Survey;
  /** A layout ready to be changed. It is not kept until it is put in. */
  draft(ground: string, seed: number): TrackDesign;
  /** The number for the next one. */
  readonly nextId: string;
  /** Keeps a layout, in the place of the one with the same id. */
  put(design: TrackDesign): void;
  remove(id: string): void;
  dump(): unknown;
  /** Throws on malformed data and then changes nothing. */
  load(data: unknown): void;
  reset(): void;
}

const record = (v: unknown, what: string): Record<string, unknown> => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Error(`layouts: bad ${what}`);
  return v as Record<string, unknown>;
};
const list = (v: unknown, what: string, least: number, most: number): unknown[] => {
  if (!Array.isArray(v) || v.length < least || v.length > most) throw new Error(`layouts: bad ${what}`);
  return v;
};
const within = (v: unknown, [low, high]: readonly [number, number], what: string): number => {
  if (typeof v !== 'number' || !(v >= low && v <= high)) throw new Error(`layouts: bad ${what}`);
  return v;
};

export const tidyName = (name: string): string => name.replace(/\s+/g, ' ').trim().slice(0, NAME_LENGTH).trim();

/** Reads a design from a save or a file. Throws when it is none. */
export const parseDesign = (data: unknown, id: string): TrackDesign => {
  const d = record(data, 'layout');
  const name = typeof d['name'] === 'string' ? tidyName(d['name']) : '';
  if (!name) throw new Error('layouts: bad name');
  const ground = TRACKS.find((t) => t.id === d['ground']);
  if (!ground) throw new Error('layouts: unknown ground');
  const [fewest, most] = DESIGN_LIMITS.points;
  const points = list(d['points'], 'points', fewest, most).map((v): DesignPoint => {
    const p = record(v, 'point');
    return { x: within(p['x'], SHEET.x, 'point'), z: within(p['z'], SHEET.z, 'point') };
  });
  const obstacles = list(d['obstacles'], 'obstacles', 0, DESIGN_LIMITS.obstacles).map((v) => {
    const o = record(v, 'obstacle');
    const kind = OBSTACLES.find((k) => k.kind === o['kind'])?.kind;
    if (!kind) throw new Error('layouts: unknown obstacle');
    return { kind, at: within(o['at'], [0, points.length], 'obstacle') };
  });
  const { start } = d;
  return { id, name, ground: ground.id, points, obstacles, ...(start === undefined ? {} : { start: within(start, [0, points.length], 'start') }) };
};

export const createLayoutStore = (changed: () => void = () => undefined): LayoutStore => {
  let designs: readonly TrackDesign[] = [];
  /** Numbers are never used twice, or a new layout would inherit the lap records of an old one. */
  let next = 1;
  const surveys = new WeakMap<TrackDesign, Survey>();
  const surveyed = (design: TrackDesign): Survey => {
    let s = surveys.get(design);
    if (!s) surveys.set(design, (s = survey(design)));
    return s;
  };
  const settle = (all: readonly TrackDesign[]): void => {
    designs = all;
    setOwnTracks(all.map(surveyed).flatMap((s) => (s.faults.length === 0 ? [s.def] : [])));
  };

  return {
    get designs() {
      return designs;
    },
    get full() {
      return designs.length >= MOST_LAYOUTS;
    },
    get nextId() {
      return `own-${next}`;
    },
    survey: surveyed,
    draft: (ground, seed) => {
      let n = 1;
      while (designs.some((d) => d.name === `Layout ${n}`)) n++;
      return drawLayout(`own-${next}`, `Layout ${n}`, ground, seed);
    },
    put: (design) => {
      const known = designs.some((d) => d.id === design.id);
      if (!known && designs.length >= MOST_LAYOUTS) return;
      if (!known) next = Math.max(next, Number(design.id.replace('own-', '')) || 0) + 1;
      settle(known ? designs.map((d) => (d.id === design.id ? design : d)) : [...designs, design]);
      changed();
    },
    remove: (id) => {
      settle(designs.filter((d) => d.id !== id));
      changed();
    },
    dump: () => ({ next, designs }),
    load: (data) => {
      const root = record(data, 'data');
      const read = list(root['designs'], 'list', 0, MOST_LAYOUTS).map((v) => {
        const { id } = record(v, 'layout');
        if (typeof id !== 'string' || !/^own-\d{1,9}$/.test(id)) throw new Error('layouts: bad id');
        return parseDesign(v, id);
      });
      if (new Set(read.map((d) => d.id)).size < read.length) throw new Error('layouts: two with the same id');
      next = Math.max(within(root['next'], [1, 1e9], 'number'), ...read.map((d) => Number(d.id.slice(4)) + 1));
      settle(read);
    },
    reset: () => {
      next = 1;
      settle([]);
    },
  };
};
