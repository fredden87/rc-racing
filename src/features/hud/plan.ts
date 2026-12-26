import { wrap } from '@/shared';
import type { LinePoint, Track } from '@/features/tracks';

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** A track seen from above in SVG coordinates (y down), one unit per metre. */
export interface TrackPlan {
  readonly viewBox: Box;
  /** The lap and the pit lane alone, without the way to the drivers' stand. */
  readonly lapBox: Box;
  /** Closed centre line, starting at the start line in the direction of travel. */
  readonly line: string;
  /** The jumps from take-off to landing, as wide as the track. */
  readonly jumps: string;
  readonly pit: string;
  /** Beside the middle of the pit lane, on the side away from the track. */
  readonly pitSign: { readonly x: number; readonly y: number };
  readonly startLine: string;
  /** Small arrow just past the line, showing the direction of travel. */
  readonly arrow: string;
  /** The gates of a boulder course in order, each with the middle and the line from post to post. */
  readonly gates: readonly { readonly x: number; readonly y: number; readonly line: string }[];
  /** What the judges of a drift course look at, in order: the place of its number, and for a zone the line along the edge. */
  readonly marks: readonly { readonly x: number; readonly y: number; readonly line: string }[];
  readonly stand: { readonly x: number; readonly y: number };
  /** 1, or -1 when the plan is turned half round so that the drivers' stand is at the bottom. */
  readonly flip: 1 | -1;
}

const SPACING = 0.5;
const PAD = 2.4;

export const trackPlan = (track: Track): TrackPlan => {
  const { center, pit, startS } = track;
  const stand = track.def.stand;
  const p: LinePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  const count = Math.ceil(center.length / SPACING);
  let middle = 0;
  for (let i = 0; i < count; i++) middle += center.at((i / count) * center.length, p).z / count;
  // A half turn keeps the direction of travel: clockwise stays clockwise.
  const flip = stand.z < middle ? -1 : 1;

  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  const around = (): Box => ({ x: x0 - PAD, y: y0 - PAD, width: x1 - x0 + PAD * 2, height: y1 - y0 + PAD * 2 });
  const point = (x: number, z: number): string => {
    const u = x * flip;
    const v = z * flip;
    x0 = Math.min(x0, u);
    x1 = Math.max(x1, u);
    y0 = Math.min(y0, v);
    y1 = Math.max(y1, v);
    return `${u.toFixed(2)} ${v.toFixed(2)}`;
  };
  /** Point at distance `s`, `offset` metres left of travel. */
  const at = (s: number, offset: number): string => {
    center.at(s, p);
    return point(p.x + p.tz * offset, p.z - p.tx * offset);
  };

  const line = `M${Array.from({ length: count }, (_, i) => at(wrap(startS + (i / count) * center.length, center.length), 0)).join('L')}Z`;
  const pitLength = wrap(pit.exit - pit.entry, center.length);
  const steps = Math.max(2, Math.ceil(pitLength / SPACING));
  const lane = Array.from({ length: steps + 1 }, (_, i) => {
    const s = wrap(pit.entry + (i / steps) * pitLength, center.length);
    return at(s, pit.laneOffset(s));
  });
  const mid = wrap(pit.entry + pitLength / 2, center.length);
  const beside = pit.laneOffset(mid) + Math.sign(pit.laneOffset(mid)) * 1.5;
  center.at(mid, p);
  const pitSign = { x: (p.x + p.tz * beside) * flip, y: (p.z - p.tx * beside) * flip };
  const half = center.at(startS, p).half;
  const across = (s: number, side: 1 | -1): string => at(s, center.at(s, p).half * side);
  const jumps = track.jumps.map((j) => {
    const span = wrap(j.landing - j.takeoff, center.length);
    const cuts = Math.max(1, Math.ceil(span / SPACING));
    const along = (side: 1 | -1): string[] => Array.from({ length: cuts + 1 }, (_, i) => across(wrap(j.takeoff + (i / cuts) * span, center.length), side));
    return `M${[...along(1), ...along(-1).reverse()].join('L')}Z`;
  });
  const startLine = `M${at(startS, half)}L${at(startS, -half)}`;
  const arrow = `M${at(startS + 3.2, 0)}L${at(startS + 2, 0.7)}L${at(startS + 2, -0.7)}Z`;

  const gates = (track.course?.gates ?? []).map((g) => {
    const [dx, dz] = [Math.cos(g.yaw) * g.half, -Math.sin(g.yaw) * g.half];
    return { x: g.x * flip, y: g.z * flip, line: `M${point(g.x + dx, g.z + dz)}L${point(g.x - dx, g.z - dz)}` };
  });

  const marks = (track.marks ?? []).map((m) => {
    const long = wrap(m.to - m.from, center.length);
    const out = m.side * m.out;
    const steps = m.kind === 'zone' ? Math.ceil(long / SPACING) : 0;
    const line = Array.from({ length: steps && steps + 1 }, (_, i) => at(m.from + (i / steps) * long, out)).join('L');
    center.at(wrap(m.from + long / 2, center.length), p);
    return { x: (p.x + p.tz * out) * flip, y: (p.z - p.tx * out) * flip, line: line && `M${line}` };
  });

  const lapBox = around();
  point(stand.x, stand.z);

  return {
    viewBox: around(),
    lapBox,
    line,
    jumps: jumps.join(''),
    pit: `M${lane.join('L')}`,
    pitSign,
    startLine,
    arrow,
    gates,
    marks,
    stand: { x: stand.x * flip, y: stand.z * flip },
    flip,
  };
};
