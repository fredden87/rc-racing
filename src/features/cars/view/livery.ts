import type * as THREE from 'three';
import type { Brand } from '@/shared';
import { clamp, FONT, isLight, lerp } from '@/shared';
import { canvasTexture } from '@/shared/render';
import type { PowerType } from '@/features/powertrain';
import type { LiveryPattern } from '../types';
import type { Bounds, Region } from './atlas';
import { REGIONS } from './atlas';
import type { Dims } from './dims';
import type { BodyShape } from './shapes';
import type { Hole, Profile } from './shell';

export interface PaintJob {
  readonly base: string;
  readonly accent: string;
  readonly trim: string;
  readonly pattern: LiveryPattern;
  readonly number: number;
  readonly power: PowerType;
  readonly sponsor: Brand | null;
}

const DARK = '#14171a';
const DECAL_WHITE = '#f4f1e8';
/** Lettering that can be read on this paint. */
const inkOn = (paint: string): string => (isLight(paint) ? DARK : DECAL_WHITE);

type Point = readonly [number, number];
/** Maps a pattern coordinate to canvas pixels. */
type Map2 = (a: number, b: number) => Point;

const path = (g: CanvasRenderingContext2D, points: readonly Point[], close = true): void => {
  g.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
  if (close) g.closePath();
};

const fill = (g: CanvasRenderingContext2D, map: Map2, points: readonly Point[], color: string): void => {
  path(g, points.map(([a, b]) => map(a, b)));
  g.fillStyle = color;
  g.fill();
};

const line = (g: CanvasRenderingContext2D, map: Map2, points: readonly Point[], color: string, width: number, close = false): void => {
  path(g, points.map(([a, b]) => map(a, b)), close);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.stroke();
};

/** Points along a cubic Bezier, for curves in pattern coordinates. */
const bezier = (p0: Point, p1: Point, p2: Point, p3: Point, n = 14): Point[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    const at = (k: 0 | 1): number => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k];
    return [at(0), at(1)] as const;
  });

/** A rounded flame tongue reaching back from the nose. */
const tongue = (centre: number, length: number, width: number): Point[] => [
  ...bezier([1.06, centre + width], [1.06 - length * 0.5, centre + width], [1.06 - length * 0.8, centre + width * 0.35], [1.06 - length, centre]),
  ...bezier([1.06 - length, centre], [1.06 - length * 0.82, centre - width * 0.3], [1.06 - length * 0.5, centre - width * 0.75], [1.06, centre - width]),
];

/** Side graphics: a runs 0 (tail) to 1 (nose), b 0 (sill) to 1 (belt line) and beyond. */
const sidePattern = (g: CanvasRenderingContext2D, m: Map2, job: PaintJob, px: number): void => {
  const { accent, trim } = job;
  switch (job.pattern) {
    case 'sweep': {
      const curve = [...bezier([-0.05, 1.5], [0.18, 1.3], [0.28, 0.55], [0.55, 0.45]), ...bezier([0.55, 0.45], [0.74, 0.37], [0.9, 0.42], [1.05, 0.2])];
      fill(g, m, [[-0.05, -0.3], ...curve, [1.05, -0.3]], accent);
      line(g, m, curve.map(([a, b]) => [a, b + 0.14] as const), trim, 4.5 * px);
      line(g, m, curve.map(([a, b]) => [a, b + 0.3] as const), accent, 2 * px);
      break;
    }
    case 'split':
      fill(g, m, [[-0.05, -0.3], [0.52, -0.3], [0.34, 2.6], [-0.05, 2.6]], accent);
      line(g, m, [[0.52, -0.3], [0.34, 2.6]], trim, 6 * px);
      line(g, m, [[0.58, -0.3], [0.4, 2.6]], accent, 3 * px);
      break;
    case 'bolt': {
      const bolt: Point[] = [[1.05, 0.66], [1.05, 0.98], [0.54, 1.04], [0.62, 0.76], [0.3, 0.82], [0.38, 0.55], [-0.03, 0.34], [0.52, 0.22], [0.45, 0.5], [0.76, 0.42], [0.69, 0.66]];
      fill(g, m, bolt, accent);
      line(g, m, bolt, trim, 2.6 * px, true);
      break;
    }
    case 'stripes':
      fill(g, m, [[-0.05, 0.42], [1.05, 0.42], [1.05, 0.66], [-0.05, 0.66]], accent);
      fill(g, m, [[-0.05, 0.73], [1.05, 0.73], [1.05, 0.83], [-0.05, 0.83]], trim);
      fill(g, m, [[-0.05, 0.31], [1.05, 0.31], [1.05, 0.36], [-0.05, 0.36]], accent);
      break;
    case 'checker':
      for (let i = 0; i < 9; i++)
        for (let j = -2; j < 11; j++) {
          const a = i * 0.045;
          const b = j * 0.22;
          if ((i + j) % 2 === 0 || i > 4 + j * 0.45) continue;
          fill(g, m, [[a, b], [a + 0.045, b], [a + 0.045, b + 0.22], [a, b + 0.22]], accent);
        }
      fill(g, m, [[0.42, -0.3], [1.05, -0.3], [1.05, 0.3], [0.48, 0.3]], accent);
      line(g, m, [[0.45, 0.4], [1.05, 0.4]], trim, 3 * px);
      break;
    case 'scallop':
      for (const [centre, length, width] of [[0.92, 0.5, 0.2], [0.52, 0.72, 0.22], [0.1, 0.44, 0.2]] as const) {
        const shape = tongue(centre, length, width);
        fill(g, m, shape, accent);
        line(g, m, shape, trim, 2.4 * px);
      }
      break;
    case 'blocks':
      fill(g, m, [[-0.05, -0.3], [0.18, -0.3], [0.3, 2.6], [-0.05, 2.6]], accent);
      fill(g, m, [[0.23, -0.3], [0.29, -0.3], [0.41, 2.6], [0.35, 2.6]], trim);
      fill(g, m, [[0.76, -0.3], [1.08, -0.3], [1.1, 0.52], [0.84, 0.52]], accent);
      fill(g, m, [[0.68, -0.3], [0.72, -0.3], [0.8, 0.52], [0.76, 0.52]], trim);
      break;
    case 'plain':
      line(g, m, [[-0.05, 0.78], [1.05, 0.78]], accent, 2.5 * px);
      break;
  }
  fill(g, m, [[-0.05, -0.5], [1.05, -0.5], [1.05, job.pattern === 'plain' ? 0.08 : 0.13], [-0.05, job.pattern === 'plain' ? 0.08 : 0.13]], trim);
};

/** Top graphics: a runs tail to nose, b 0 (right) to 1 (left). */
const topPattern = (g: CanvasRenderingContext2D, m: Map2, job: PaintJob, px: number): void => {
  const { accent, trim } = job;
  switch (job.pattern) {
    case 'sweep': {
      const edge = bezier([0.34, -0.05], [0.18, 0.3], [0.18, 0.7], [0.34, 1.05]);
      fill(g, m, [[-0.05, -0.05], ...edge, [-0.05, 1.05]], accent);
      line(g, m, edge.map(([a, b]) => [a + 0.04, b] as const), trim, 4 * px);
      fill(g, m, [[1.05, 0.36], [0.82, 0.5], [1.05, 0.64]], accent);
      break;
    }
    case 'split':
      fill(g, m, [[-0.05, -0.05], [0.34, -0.05], [0.52, 1.05], [-0.05, 1.05]], accent);
      line(g, m, [[0.34, -0.05], [0.52, 1.05]], trim, 6 * px);
      line(g, m, [[0.4, -0.05], [0.58, 1.05]], accent, 3 * px);
      break;
    case 'bolt': {
      const bolt: Point[] = [[1.05, 0.64], [0.6, 0.6], [0.68, 0.53], [0.34, 0.56], [0.4, 0.49], [-0.03, 0.42], [0.38, 0.37], [0.33, 0.45], [0.68, 0.39], [0.6, 0.48], [1.05, 0.38]];
      fill(g, m, bolt, accent);
      line(g, m, bolt, trim, 2.6 * px, true);
      break;
    }
    case 'stripes':
      for (const [from, to, color] of [[0.39, 0.475, accent], [0.525, 0.61, accent], [0.355, 0.375, trim], [0.625, 0.645, trim]] as const)
        fill(g, m, [[-0.05, from], [1.05, from], [1.05, to], [-0.05, to]], color);
      break;
    case 'checker':
      for (let i = 0; i < 7; i++)
        for (let j = 0; j < 10; j++) {
          if ((i + j) % 2 === 0) continue;
          const a = i * 0.045;
          fill(g, m, [[a, j * 0.1], [a + 0.045, j * 0.1], [a + 0.045, j * 0.1 + 0.1], [a, j * 0.1 + 0.1]], accent);
        }
      line(g, m, [[0.34, -0.05], [0.34, 1.05]], trim, 4 * px);
      break;
    case 'scallop':
      for (const [centre, length, width] of [[0.2, 0.42, 0.11], [0.5, 0.62, 0.13], [0.8, 0.42, 0.11]] as const) {
        const shape = tongue(centre, length, width);
        fill(g, m, shape, accent);
        line(g, m, shape, trim, 2.4 * px);
      }
      break;
    case 'blocks':
      fill(g, m, [[-0.05, -0.05], [0.22, -0.05], [0.3, 1.05], [-0.05, 1.05]], accent);
      fill(g, m, [[0.34, -0.05], [0.38, -0.05], [0.46, 1.05], [0.42, 1.05]], trim);
      fill(g, m, [[0.8, -0.05], [1.05, -0.05], [1.05, 0.3], [0.86, 0.3]], accent);
      fill(g, m, [[0.86, 0.7], [1.05, 0.7], [1.05, 1.05], [0.8, 1.05]], accent);
      break;
    case 'plain':
      break;
  }
};

const inPanel = (g: CanvasRenderingContext2D, region: Region, size: number, draw: () => void): void => {
  g.save();
  g.beginPath();
  // A couple of texels of bleed keeps mipmaps from pulling in the neighbour.
  g.rect(region.x * size - 2, region.y * size - 2, region.w * size + 4, region.h * size + 4);
  g.clip();
  draw();
  g.restore();
};

/** Draws in millimetres around a canvas point, whatever the region's scale. */
const stamp = (g: CanvasRenderingContext2D, at: Point, kx: number, ky: number, angle: number, draw: () => void): void => {
  g.save();
  g.translate(at[0], at[1]);
  g.scale(kx / 1000, ky / 1000);
  g.rotate(angle);
  draw();
  g.restore();
};

const text = (g: CanvasRenderingContext2D, words: string, x: number, y: number, height: number, color: string, style = '900', most?: number): void => {
  g.font = `${style} ${height}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(words, x, y + height * 0.05, most);
};

/** A sponsor decal, drawn around the origin in millimetres. */
const sticker = (g: CanvasRenderingContext2D, words: string, width: number, height: number, back: string, ink: string): void => {
  g.fillStyle = back;
  g.fillRect(-width / 2, -height / 2, width, height);
  g.font = `italic 900 ${height * 0.72}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = ink;
  g.fillText(words, 0, height * 0.05, width * 0.9);
};

/** The white race number every car carries [convention at every club meeting]. */
const roundel = (g: CanvasRenderingContext2D, value: number, radius: number, ring: string): void => {
  g.beginPath();
  g.arc(0, 0, radius, 0, Math.PI * 2);
  g.fillStyle = DECAL_WHITE;
  g.fill();
  g.lineWidth = radius * 0.14;
  g.strokeStyle = ring;
  g.stroke();
  text(g, String(value), 0, 0, radius * (value > 9 ? 1.2 : 1.45), DARK);
};

const numberPlate = (g: CanvasRenderingContext2D, value: number, height: number): void => {
  g.fillStyle = DECAL_WHITE;
  g.fillRect(-height * 0.72, -height * 0.58, height * 1.44, height * 1.16);
  text(g, String(value), 0, 0, height, DARK);
};

const headlight = (g: CanvasRenderingContext2D, width: number, height: number): void => {
  g.beginPath();
  g.ellipse(0, 0, width / 2, height / 2, 0, 0, Math.PI * 2);
  g.fillStyle = DARK;
  g.fill();
  g.beginPath();
  g.ellipse(0, 0, width * 0.38, height * 0.36, 0, 0, Math.PI * 2);
  g.fillStyle = '#dfe8ee';
  g.fill();
  g.beginPath();
  g.ellipse(width * 0.08, -height * 0.08, width * 0.13, height * 0.14, 0, 0, Math.PI * 2);
  g.fillStyle = '#ffffff';
  g.fill();
};

const glass = (g: CanvasRenderingContext2D, points: readonly Point[], frame: string, px: number): void => {
  const ys = points.map((p) => p[1]);
  const xs = points.map((p) => p[0]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const tint = g.createLinearGradient(x0, Math.min(...ys), x1, Math.max(...ys));
  tint.addColorStop(0, '#0b1116');
  tint.addColorStop(0.42, '#1b2a36');
  tint.addColorStop(0.5, '#46606f');
  tint.addColorStop(0.58, '#1b2a36');
  tint.addColorStop(1, '#0b1116');
  path(g, points);
  g.fillStyle = tint;
  g.fill();
  g.lineJoin = 'round';
  g.lineWidth = 2.6 * px;
  g.strokeStyle = frame;
  g.stroke();
};

/** Paints the car's one texture: livery, windows, numbers and decals. */
export const paintLivery = (
  profile: Profile,
  shape: BodyShape,
  d: Dims,
  bounds: Bounds,
  job: PaintJob,
  holes: readonly Hole[],
  size: number,
): THREE.CanvasTexture => {
  const { greenhouse: cab } = shape;
  const sec = (z: number): number[] => profile.section(z);
  const sillAt = (z: number): number => sec(z)[1] as number;
  const beltX = (z: number): number => sec(z)[4] as number;
  const beltY = (z: number): number => sec(z)[5] as number;
  const edgeX = (z: number): number => sec(z)[8] as number;
  const edgeY = (z: number): number => sec(z)[9] as number;
  const low = Math.min(...profile.stations.map(sillAt));
  const belt = Math.max(beltY(cab.cowl), beltY(cab.back));
  const length = bounds.zMax - bounds.zMin;
  // An open cockpit: neither windows nor doors.
  const open = shape.driver !== undefined;
  const fuel = job.power === 'nitro' ? 'KETTLE FUEL' : 'VOLTA CELLS';

  return canvasTexture(size, size, (g) => {
    g.fillStyle = job.base;
    g.fillRect(0, 0, size, size);

    // Both sides.
    for (const side of [1, -1]) {
      const region = side > 0 ? REGIONS.left : REGIONS.right;
      const kz = (region.w * size) / length;
      const ky = (region.h * size) / (bounds.yMax - bounds.yMin);
      const px = kz / 1000;
      const world = (z: number, y: number): Point => [
        region.x * size + (side > 0 ? bounds.zMax - z : z - bounds.zMin) * kz,
        region.y * size + (bounds.yMax - y) * ky,
      ];
      inPanel(g, region, size, () => {
        sidePattern(g, (a, b) => world(lerp(bounds.zMin, bounds.zMax, a), lerp(low, belt, b)), job, px);

        const front = cab.cowl - 0.011;
        const rear = cab.back + 0.012;
        const pillar = lerp(cab.roofRear, cab.roofFront, 0.3);
        const window: Point[] = [
          world(front, beltY(front) + 0.005),
          world(cab.roofFront - 0.002, edgeY(cab.roofFront) - 0.006),
          world(pillar, edgeY(pillar) - 0.006),
          world(cab.roofRear + 0.002, edgeY(cab.roofRear) - 0.006),
          world(rear, beltY(rear) + 0.006),
          world(pillar, beltY(pillar) + 0.005),
        ];
        if (!open) {
          glass(g, window, job.trim, px);
          line(g, world, [[pillar, beltY(pillar) + 0.004], [pillar, edgeY(pillar) - 0.005]], job.trim, 5 * px);

          // Door shut line and catch.
          const doorFront = cab.cowl - 0.018;
          const doorRear = pillar - 0.006;
          line(g, world, [[doorFront, beltY(doorFront) + 0.002], [doorFront, sillAt(doorFront) + 0.012], [doorRear, sillAt(doorRear) + 0.012], [doorRear, beltY(doorRear) + 0.002]], 'rgba(0,0,0,0.45)', 0.9 * px);
          line(g, world, [[doorRear + 0.008, beltY(doorRear) - 0.004], [doorRear + 0.02, beltY(doorRear) - 0.004]], 'rgba(0,0,0,0.6)', 1.6 * px);
        }

        const pods = shape.pods;
        const z = shape.door;
        const y = pods ? pods.top + (open ? 0.0125 : 0.015) : (sillAt(z) + beltY(z)) / 2;
        const radius = open ? 8.5 : pods ? 15 : clamp((beltY(z) - sillAt(z)) * 460, 16, 25);
        stamp(g, world(z, y), kz, ky, 0, () => roundel(g, job.number, radius, job.trim));

        const lower = (at: number): number => (pods ? d.deck + 0.01 : lerp(sillAt(at), beltY(at), 0.42));
        const rearZ = pods ? lerp(pods.from, pods.to, 0.28) : d.rear.z + (shape.arches ? d.rear.radius + 0.02 : 0.015);
        const frontZ = pods ? lerp(pods.from, pods.to, 0.76) : d.front.z - (shape.arches ? d.front.radius + 0.022 : 0.028);
        stamp(g, world(rearZ, lower(rearZ)), kz, ky, 0, () => sticker(g, fuel, 42, 10, job.trim, job.base));
        stamp(g, world(frontZ, lower(frontZ)), kz, ky, 0, () => sticker(g, 'OXBOW TIRES', 40, 9, DECAL_WHITE, DARK));
        if (!pods)
          stamp(g, world(cab.back - 0.02, beltY(cab.back - 0.02) - 0.009), kz, ky, 0, () => sticker(g, job.power === 'nitro' ? 'PIPEWORKS' : 'BRUSHLESS', 36, 8, DARK, DECAL_WHITE));
      });
    }

    // Seen from above.
    const region = REGIONS.top;
    const kz = (region.w * size) / length;
    const kx = (region.h * size) / (2 * bounds.xMax);
    const px = kz / 1000;
    const world = (z: number, x: number): Point => [region.x * size + (z - bounds.zMin) * kz, region.y * size + (bounds.xMax - x) * kx];
    const halfWidth = bounds.xMax - 0.008;
    inPanel(g, region, size, () => {
      topPattern(g, (a, b) => world(lerp(bounds.zMin, bounds.zMax, a), lerp(-halfWidth, halfWidth, b)), job, px);

      if (open) {
        // The hole the driver sits in, with a padded rim, and the number on the nose, read from the front.
        const [from, to] = [cab.roofFront + 0.001, cab.cowl - 0.006];
        const rim: Point[] = [[from, 0.013], [lerp(from, to, 0.6), 0.0165], [to, 0.009], [to, -0.009], [lerp(from, to, 0.6), -0.0165], [from, -0.013]].map(([z = 0, x = 0]) => world(z, x));
        path(g, rim);
        g.fillStyle = DARK;
        g.fill();
        g.lineJoin = 'round';
        g.lineWidth = 3 * px;
        g.strokeStyle = job.trim;
        g.stroke();
        stamp(g, world(d.front.z - 0.054, 0), kz, kx, -Math.PI / 2, () => roundel(g, job.number, 12, job.trim));
      } else {
        const screenLow = cab.cowl - 0.005;
        const screenHigh = cab.roofFront + 0.004;
        const lowHalf = lerp(edgeX(screenLow), beltX(screenLow), 0.45) * 0.92;
        const highHalf = edgeX(screenHigh) * 0.9;
        glass(g, [world(screenLow, lowHalf), world(screenHigh, highHalf), world(screenHigh, -highHalf), world(screenLow, -lowHalf)], job.trim, px);
        const backHigh = cab.roofRear - 0.004;
        const backLow = cab.back + 0.005;
        glass(g, [world(backHigh, edgeX(backHigh) * 0.86), world(backHigh, -edgeX(backHigh) * 0.86), world(backLow, -edgeX(backLow) * 0.9), world(backLow, edgeX(backLow) * 0.9)], job.trim, px);

        // Number at the top of the windscreen, read from the front, and on the roof, read from behind.
        const screen = lerp(screenHigh, screenLow, 0.34);
        stamp(g, world(screen, 0), kz, kx, -Math.PI / 2, () => numberPlate(g, job.number, 15));
        const roof = (cab.roofFront + cab.roofRear) / 2;
        const roofSize = clamp(Math.min(cab.roofFront - cab.roofRear, edgeX(roof) * 1.6) * 620, 18, 36);
        stamp(g, world(roof, 0), kz, kx, Math.PI / 2, () => roundel(g, job.number, roofSize * 0.78, job.trim));
      }

      const hood = lerp(cab.cowl, profile.zMax, shape.arches ? 0.42 : 0.3);
      const hoodWidth = clamp(beltX(hood) * 1300, 30, 62);
      if (!open) stamp(g, world(hood, 0), kz, kx, -Math.PI / 2, () => sticker(g, job.sponsor?.short ?? 'TENTHS', hoodWidth, hoodWidth * 0.25, job.sponsor?.back ?? job.trim, job.sponsor?.ink ?? inkOn(job.trim)));

      if (d.style === 'touring' || d.style === 'truggy') {
        const z = profile.zMax - 0.022;
        for (const x of [-1, 1]) stamp(g, world(z, x * beltX(z) * 0.6), kz, kx, 0, () => headlight(g, 15, 22));
      }

      for (const h of holes) {
        const corners: Point[] = [world(h.z0, h.x0), world(h.z1, h.x0), world(h.z1, h.x1), world(h.z0, h.x1)];
        path(g, corners);
        g.strokeStyle = DARK;
        g.lineWidth = 7 * px;
        g.stroke();
      }
    });

    // Wing: lettering read from behind.
    const wing = REGIONS.wing;
    inPanel(g, wing, size, () => {
      g.translate(wing.x * size, wing.y * size);
      const w = wing.w * size;
      const h = wing.h * size;
      g.fillStyle = job.sponsor?.back ?? job.trim;
      g.fillRect(-2, -2, w + 4, h + 4);
      g.fillStyle = job.sponsor?.bar ?? job.accent;
      g.fillRect(-2, h * 0.76, w + 4, h * 0.1);
      text(g, job.sponsor?.short ?? 'TENTHS', w * 0.4, h * 0.42, h * 0.6, job.sponsor?.ink ?? inkOn(job.trim), 'italic 900', w * 0.68);
      g.fillStyle = DECAL_WHITE;
      g.fillRect(w * 0.77, h * 0.1, w * 0.17, h * 0.62);
      text(g, String(job.number), w * 0.855, h * 0.41, h * 0.58, DARK);
    });

    // Nose face: lamps and grille. Tail face: tail lamps.
    for (const nose of [true, false]) {
      const face = nose ? REGIONS.nose : REGIONS.tail;
      inPanel(g, face, size, () => {
        g.translate(face.x * size, face.y * size);
        const w = face.w * size;
        const h = face.h * size;
        g.fillStyle = job.base;
        g.fillRect(-2, -2, w + 4, h + 4);
        g.fillStyle = job.trim;
        g.fillRect(-2, h * 0.72, w + 4, h * 0.3);
        if (nose) {
          g.fillStyle = DARK;
          g.fillRect(w * 0.34, h * 0.24, w * 0.32, h * 0.46);
          g.fillStyle = '#8d969c';
          for (let i = 1; i < 4; i++) g.fillRect(w * 0.35, h * (0.24 + i * 0.11), w * 0.3, h * 0.025);
          for (const x of [0.2, 0.8]) {
            g.fillStyle = DARK;
            g.fillRect(w * (x - 0.1), h * 0.26, w * 0.2, h * 0.34);
            g.fillStyle = '#e8eef2';
            g.fillRect(w * (x - 0.08), h * 0.3, w * 0.16, h * 0.24);
          }
        } else {
          for (const x of [0.17, 0.83]) {
            g.fillStyle = DARK;
            g.fillRect(w * (x - 0.11), h * 0.2, w * 0.22, h * 0.34);
            g.fillStyle = '#c4221c';
            g.fillRect(w * (x - 0.09), h * 0.24, w * 0.18, h * 0.26);
          }
          // Between the lamps, however wide the tail is, and below the edge of an open bed.
          const bed = shape.stations[0];
          const top = bed?.rail ? (bed.y1 - bed.yc) / (bed.y1 - bed.y0) : 0;
          const y = h * Math.max(0.38, top + 0.21);
          const tall = Math.min(h * 0.3, w * 0.11);
          // Without a wing this is where a sponsor is read from behind.
          const brand = shape.wing ? null : job.sponsor;
          if (brand) {
            g.fillStyle = brand.back;
            g.fillRect(w * 0.29, y - tall * 0.68, w * 0.42, tall * 1.36);
          }
          text(g, brand?.short ?? 'TENTHS', w / 2, y, tall, brand?.ink ?? inkOn(job.base), '900', w * 0.39);
        }
      });
    }

    // Plain swatches for the small parts.
    const sw = REGIONS.swatch;
    [job.base, job.accent, job.trim, DARK].forEach((color, i) => {
      g.fillStyle = color;
      g.fillRect((sw.x + (sw.w * i) / 4) * size - 1, sw.y * size - 2, (sw.w * size) / 4 + 2, sw.h * size + 4);
    });
  });
};
