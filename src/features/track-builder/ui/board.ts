/** The drawing on the board, as SVG: one unit is a metre, turned half round so that the drivers' stand is at the bottom. */
import type { SurfaceId } from '@/features/surfaces';
import type { DesignPoint, ObstacleKind, Survey, TrackDesign } from '@/features/tracks';

export type Selection = { readonly kind: 'point' | 'obstacle'; readonly index: number } | null;

const VIEW = { x: -27, y: -32, width: 54, height: 45 } as const;
/** What the ground looks like on paper. */
const TONES: Record<SurfaceId, string> = {
  clay: '#9a5f3f',
  gravel: '#8d7d66',
  grass: '#5d7a43',
  asphalt: '#5f666a',
  carpet: '#4c6580',
  turf: '#4f8056',
  dirt: '#8a6a48',
  sand: '#b59a6a',
  wood: '#a07c50',
  snow: '#93a4b8',
  ice: '#7fb0c8',
  powder: '#c3ccd6',
  rock: '#a9805a',
};

const xy = (p: DesignPoint): string => `${(-p.x).toFixed(2)} ${(-p.z).toFixed(2)}`;
const path = (points: readonly DesignPoint[]): string => `M${points.map(xy).join('L')}`;

/** Where the lips of an obstacle are, as shares of its length. The hole of a double lies between its two. */
const LIPS: Record<ObstacleKind, readonly number[]> = { tabletop: [0.29, 0.64], double: [0.29, 0.62], kicker: [0.9], rollers: [0.125, 0.375, 0.625, 0.875] };
const obstacleMarks = (kind: ObstacleKind, run: readonly DesignPoint[], half: number): string => {
  const on = (share: number): number => Math.min(run.length - 2, Math.max(0, Math.round(share * (run.length - 1))));
  const lips = LIPS[kind].map((share) => {
    const a = run[on(share)] ?? { x: 0, z: 0 };
    const b = run[on(share) + 1] ?? a;
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const [ax, az] = [((b.z - a.z) / l) * half * 0.92, ((b.x - a.x) / l) * half * 0.92];
    return `<path class="lip" d="${path([{ x: a.x + ax, z: a.z - az }, { x: a.x - ax, z: a.z + az }])}"/>`;
  });
  const [from = 0, to = 1] = LIPS[kind];
  const top = kind === 'tabletop' || kind === 'double' ? `<path class="${kind === 'double' ? 'hole' : 'top'}" d="${path(run.slice(on(from), on(to) + 1))}" stroke-width="${(half * 1.84).toFixed(2)}"/>` : '';
  return top + lips.join('');
};

export const boardFrame = `<svg viewBox="${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}" role="img" aria-label="Your layout from above">
  <defs>
    <pattern id="tb-fine" width="1" height="1" patternUnits="userSpaceOnUse"><path d="M0 0H1M0 0V1" class="fine"/></pattern>
    <pattern id="tb-coarse" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 0H5M0 0V5" class="coarse"/></pattern>
  </defs>
  <rect x="-150" y="-150" width="300" height="300" fill="url(#tb-fine)"/>
  <rect x="-150" y="-150" width="300" height="300" fill="url(#tb-coarse)"/>
  <g></g>
</svg>`;

/** Every value in here is a number or a word of ours, never text of the player's. */
export const drawBoard = (design: TrackDesign, { def, faults, sketch }: Survey, selected: Selection): string => {
  const { start } = sketch;
  const line = `${path(sketch.line)}Z`;
  const half = def.width / 2;
  const by = (along: number, left: number): DesignPoint => ({ x: start.x + start.tx * along + start.tz * left, z: start.z + start.tz * along - start.tx * left });
  const turn = (Math.atan2(start.tz, start.tx) * 180) / Math.PI;
  const on = (kind: 'point' | 'obstacle', index: number): string => (selected?.kind === kind && selected.index === index ? ' on' : '');
  return `
    <path class="verge" d="${line}" stroke-width="${def.width + 0.5}"/>
    <path class="road" d="${line}" stroke-width="${def.width}" style="stroke:${TONES[def.surface]}"/>
    <path class="pit" d="${path(sketch.pit)}"/>
    <path class="thread" d="${line}"/>
    ${sketch.obstacles.map((o, i) => `<path class="obstacle${on('obstacle', i)}" d="${path(o)}" stroke-width="${def.width}"/>${obstacleMarks(design.obstacles[i]?.kind ?? 'kicker', o, half)}`).join('')}
    <path class="start" d="${path([by(0, half), by(0, -half)])}"/>
    <path class="arrow" d="${path([by(2.6, 0), by(1.3, 0.8), by(1.3, -0.8)])}Z"/>
    <g transform="translate(${xy(sketch.stand)}) rotate(${turn.toFixed(1)})"><rect class="stand" x="-3" y="-0.7" width="6" height="1.4"/><text class="sign" y="0.42"${Math.abs(turn) > 90 ? ' transform="rotate(180)"' : ''}>DRIVERS</text></g>
    ${design.points.map((p, i) => `<circle class="point${on('point', i)}" cx="${(-p.x).toFixed(2)}" cy="${(-p.z).toFixed(2)}" r="${on('point', i) ? 0.62 : 0.42}"/>`).join('')}
    ${faults.map((f, i) => (f.at ? `<g class="fault" transform="translate(${xy(f.at)})"><circle r="2.3"/><circle class="tab" cx="1.9" cy="-1.9" r="0.95"/><text x="1.9" y="-1.42">${i + 1}</text></g>` : '')).join('')}`;
};

/** Where on the ground the pointer is, and how many metres a pixel is. */
export const onGround = (svg: SVGSVGElement, e: PointerEvent): DesignPoint & { readonly pixel: number } => {
  const m = svg.getScreenCTM();
  if (!m) return { x: 0, z: 0, pixel: 1 };
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  return { x: -p.x, z: -p.y, pixel: 1 / m.a };
};
