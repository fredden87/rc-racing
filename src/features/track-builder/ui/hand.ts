/** Mouse, pen and finger on the drawing: take hold of a point, an obstacle or the track itself and pull. */
import type { DesignPoint, Survey, TrackDesign } from '@/features/tracks';
import { insertPoint, moveObstacle, movePoint, moveStart } from '../edit';
import type { Selection } from './board';
import { onGround } from './board';

export interface Sheet {
  readonly design: TrackDesign;
  readonly survey: Survey;
  select(what: Selection): void;
  /** The design as it is under the hand, not yet for good. */
  pull(next: TrackDesign): void;
  letGo(): void;
}
interface Grip {
  readonly kind: 'point' | 'obstacle' | 'start' | 'track';
  readonly index: number;
}

const closest = (all: readonly DesignPoint[], p: DesignPoint): { readonly index: number; readonly away: number } => {
  let best = { index: -1, away: Infinity };
  all.forEach((q, index) => {
    const away = Math.hypot(q.x - p.x, q.z - p.z);
    if (away < best.away) best = { index, away };
  });
  return best;
};

/** What the pointer would take hold of. */
const under = ({ design, survey: { sketch, def } }: Sheet, p: DesignPoint & { readonly pixel: number }): Grip | null => {
  const reach = Math.max(0.9, p.pixel * 20);
  const point = closest(design.points, p);
  const obstacle = closest(sketch.obstacles.map((o) => o[o.length >> 1] ?? { x: Infinity, z: Infinity }), p);
  // The start line is as wide as the track. In its middle there is often a point, which goes first.
  const { start } = sketch;
  const ahead = Math.abs((p.x - start.x) * start.tx + (p.z - start.z) * start.tz);
  const aside = Math.abs((p.x - start.x) * start.tz - (p.z - start.z) * start.tx);
  if (ahead < Math.max(0.5, p.pixel * 12) && aside < def.width / 2 + 0.4 && point.away > 0.7) return { kind: 'start', index: -1 };
  if (point.away < reach && point.away <= obstacle.away) return { kind: 'point', index: point.index };
  if (obstacle.away < Math.max(reach, 1.4)) return { kind: 'obstacle', index: obstacle.index };
  return sketch.nearest(p).away < def.width / 2 + 0.3 ? { kind: 'track', index: -1 } : null;
};

export const addHand = (board: HTMLElement, svg: SVGSVGElement, sheet: Sheet): void => {
  let held: { grip: Grip; readonly from: DesignPoint; moved: boolean } | null = null;
  const show = (over: 'point' | 'track' | 'drag' | ''): void => {
    board.dataset['over'] = over;
  };

  svg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || held) return;
    sheet.letGo();
    const p = onGround(svg, e);
    const grip = under(sheet, p);
    if (grip) {
      held = { grip, from: p, moved: false };
      svg.setPointerCapture(e.pointerId);
    }
    sheet.select(grip?.kind === 'point' || grip?.kind === 'obstacle' ? { kind: grip.kind, index: grip.index } : null);
  });
  svg.addEventListener('pointermove', (e) => {
    const p = onGround(svg, e);
    if (!held) {
      const over = under(sheet, p)?.kind;
      return show(over === 'track' ? 'track' : over ? 'point' : '');
    }
    show('drag');
    // A click with a shaky hand is still a click.
    if (!held.moved && Math.hypot(p.x - held.from.x, p.z - held.from.z) < p.pixel * 4) return;
    held.moved = true;
    const { design, survey } = sheet;
    if (held.grip.kind === 'point') sheet.pull(movePoint(design, held.grip.index, p));
    else if (held.grip.kind === 'obstacle') sheet.pull(moveObstacle(design, held.grip.index, survey.sketch.nearest(p).at));
    else if (held.grip.kind === 'start') sheet.pull(moveStart(design, survey.sketch.nearest(p).at));
    else {
      // Pulling the track puts a point there, and from then on it is that point which moves.
      const { at } = survey.sketch.nearest(held.from);
      const bent = insertPoint(design, at, p);
      if (!bent) return;
      const index = Math.floor(at) + 1;
      held.grip = { kind: 'point', index };
      sheet.select({ kind: 'point', index });
      sheet.pull(bent);
    }
  });
  const drop = (): void => {
    held = null;
    show('');
    sheet.letGo();
  };
  svg.addEventListener('pointerup', drop);
  svg.addEventListener('pointercancel', drop);
};
