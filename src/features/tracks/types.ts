import type { Barrier, BarrierField, HeightGrid } from '@/shared';
import type { SurfaceId } from '@/features/surfaces';
import type { Furniture } from './furniture';

/** A control point of the closed centre line. Omitted values repeat the track's defaults. */
export interface TrackNode {
  readonly x: number;
  readonly z: number;
  readonly y?: number;
  readonly width?: number;
  /** Surface from this node to the next. */
  readonly surface?: SurfaceId;
}

/**
 * Something built on the track. `at` counts nodes: 3.5 lies halfway between node 3 and node 4, so
 * features stay put when other parts of the layout move.
 */
export type TrackFeature =
  | { readonly kind: 'tabletop'; readonly at: number; readonly up: number; readonly flat: number; readonly down: number; readonly height: number; readonly surface?: SurfaceId }
  | { readonly kind: 'double'; readonly at: number; readonly up: number; readonly gap: number; readonly down: number; readonly height: number; readonly surface?: SurfaceId }
  | { readonly kind: 'kicker'; readonly at: number; readonly up: number; readonly height: number; readonly surface?: SurfaceId }
  | { readonly kind: 'rollers'; readonly at: number; readonly count: number; readonly spacing: number; readonly height: number }
  /** Banked outer edge of the corner between node `at` and node `to`. */
  | { readonly kind: 'berm'; readonly at: number; readonly to: number; readonly height: number }
  /** A bend that leans as a whole, as on an oval: the outer edge lies `height` above the inner one. */
  | { readonly kind: 'bank'; readonly at: number; readonly to: number; readonly height: number };

/** A clipping point the nose should all but touch, or a zone along the edge that the tail should fill. */
export type DriftPlan =
  | { readonly kind: 'clip'; readonly at: number; readonly side: 1 | -1 }
  | { readonly kind: 'zone'; readonly from: number; readonly to: number; readonly side: 1 | -1 };

export type TimeOfDay = 'morning' | 'noon' | 'dusk' | 'night';
export type EdgeStyle = 'pipe' | 'board' | 'hose' | 'curb';
export type VenueStyle = 'claypark' | 'hall' | 'backyard' | 'beach' | 'floodlit' | 'harbour' | 'pitch' | 'winter' | 'arena' | 'rooftop' | 'fair';

export interface TrackDef {
  readonly id: string;
  readonly name: string;
  readonly place: string;
  readonly blurb: string;
  readonly venue: VenueStyle;
  /** Track surface and what lies around it. */
  readonly surface: SurfaceId;
  readonly outside: SurfaceId;
  readonly width: number;
  readonly edge: EdgeStyle;
  readonly nodes: readonly TrackNode[];
  readonly features: readonly TrackFeature[];
  /** Rolling ground around the track: height in metres and wavelength in metres. */
  readonly terrain: { readonly height: number; readonly scale: number };
  /** Pit lane beside the track, from node `at` to node `to`. side: 1 = left of travel, -1 = right. */
  readonly pit: { readonly at: number; readonly to: number; readonly side: 1 | -1 };
  /** Start line position in nodes. */
  readonly start: number;
  /** A drag strip: metres from the start line to the finish, for two cars side by side. */
  readonly strip?: number;
  /** Boulders all over the course, for crawling: gates to steer through, how high the rocks stand in metres and how close, 0..1. */
  readonly crawl?: { readonly gates: number; readonly height: number; readonly cover: number };
  /** For drifting: what the judges look at, in the order it comes up. Places count nodes, as features do. side: 1 = left of travel. */
  readonly drift?: readonly DriftPlan[];
  /** The mirrored twin of a track, see `mirror.ts`. */
  readonly mirrored?: boolean;
  /** Laps run anticlockwise: on a mirrored track, and on an oval as built. */
  readonly anticlockwise?: boolean;
  /** Where the drivers' stand is, for the prop and the fixed camera. */
  readonly stand: { readonly x: number; readonly z: number; readonly height: number };
  /** Tables for the judges of a show, one for each jump in order. `yaw` is where they look. */
  readonly judges?: readonly GridSlot[];
  readonly times: readonly TimeOfDay[];
  readonly laps: { readonly short: number; readonly normal: number; readonly long: number };
  /** What a battery is asked for here, next to Foxhole's clay: slippery ground takes less power. */
  readonly draw: number;
  readonly seed: number;
  /** On a layout of the player's own, which changes: tells one shape of it from another. */
  readonly shape?: string;
}

export interface LinePoint {
  x: number;
  y: number;
  z: number;
  /** Unit direction of travel in plan view. */
  tx: number;
  tz: number;
  /** Half width of the track. */
  half: number;
  /** Signed curvature, 1/m, positive to the left. */
  curvature: number;
  surface: number;
}

export interface Projection {
  /** Distance along the centre line, 0..length. */
  s: number;
  /** Metres left (+) or right (-) of it. */
  offset: number;
  distance: number;
}

export interface CenterLine {
  readonly length: number;
  at(s: number, out: LinePoint): LinePoint;
  /** Nearest point of the line. With `hint`, only searches a few metres around that distance. */
  project(x: number, z: number, out: Projection, hint?: number): Projection;
}

/** The fast way round: an offset from the centre line and its own curvature. */
export interface RacingLine {
  offsetAt(s: number): number;
  curvatureAt(s: number): number;
}

/** A piece of the lap, as distances along the centre line. */
export interface Stretch {
  readonly from: number;
  readonly to: number;
}

export interface JumpInfo {
  /** Take-off and landing distance along the centre line. */
  readonly takeoff: number;
  readonly landing: number;
  readonly height: number;
}

/** A piece of ground with straight sides along the axes. */
export interface Rect {
  readonly x0: number;
  readonly z0: number;
  readonly x1: number;
  readonly z1: number;
}

export interface GridSlot {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

/** Two markers on a boulder course, `half` metres left and right of the middle. `yaw` is the way through. */
export interface Gate extends GridSlot {
  readonly half: number;
}

export interface Course {
  readonly gates: readonly Gate[];
  /** Points every few centimetres from the start through all gates. */
  readonly route: readonly { readonly x: number; readonly z: number }[];
}

/** The same on the built track. A clipping point is a stretch without length. */
export interface DriftMark extends Stretch {
  readonly kind: DriftPlan['kind'];
  readonly side: 1 | -1;
  /** From the centre line to the clipping point, or to the edge that a zone lies along, m. Never negative. */
  readonly out: number;
}

export interface PitLane {
  readonly side: 1 | -1;
  /** Distances along the centre line. The lane may wrap past the start line. */
  readonly entry: number;
  readonly exit: number;
  /** Offset of the lane's middle from the centre line, positive to the left. */
  laneOffset(s: number): number;
  /** One stop per car, in order of driving. */
  readonly boxes: readonly (GridSlot & { readonly s: number })[];
}

/** A built track: everything the simulation, the AI and the renderer need. */
export interface Track {
  readonly def: TrackDef;
  readonly ground: HeightGrid;
  /** Everything a car runs into. */
  readonly barriers: BarrierField;
  /** Of those, the edging along the track and the pit lane, in order. */
  readonly edging: readonly Barrier[];
  /** What the club has fenced off: the track, the pits and the drivers' stand. Its sides are where the fence or wall is drawn. */
  readonly venue: Rect;
  /** What stands around on it, in the way of cars that leave the track. */
  readonly furniture: readonly Furniture[];
  readonly center: CenterLine;
  readonly racing: RacingLine;
  /** How steeply a banked bend leans at a distance, metres up per metre outwards. 0 on the flat. */
  bankAt(s: number): number;
  readonly jumps: readonly JumpInfo[];
  /** Rows of rollers, where a quick car hops from crest to crest. */
  readonly rollers: readonly Stretch[];
  /** Distances of the timing gates. The first is the start line. */
  readonly checkpoints: readonly number[];
  readonly startS: number;
  /** On a boulder course: its gates in order, and a way through them that can be driven. */
  readonly course?: Course;
  /** On a drift course: the clipping points and zones, in order. */
  readonly marks?: readonly DriftMark[];
  readonly grid: readonly GridSlot[];
  readonly pit: PitLane;
  /** Posts of the turn marshals, spread evenly round the lap just outside the edging. */
  readonly marshals: readonly { readonly x: number; readonly z: number; readonly s: number }[];
  /** Lateral position in the plan: |offset| / half width at a point, for wear and prop placement. */
  coverageAt(x: number, z: number): number;
}
