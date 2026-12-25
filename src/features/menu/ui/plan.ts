import type { Track, TrackDef } from '@/features/tracks';
import { buildTrack } from '@/features/tracks';
import { trackPlan } from '@/features/hud';

/** Building a track takes a while, so each one is built once, when first looked at. */
const built = new WeakMap<TrackDef, Track>();

export interface PlanDrawing {
  readonly track: Track;
  readonly node: HTMLElement;
  /** Lap length along the centre line, metres. */
  readonly length: number;
}

export const drawPlan = (def: TrackDef): PlanDrawing => {
  let track = built.get(def);
  if (!track) built.set(def, (track = buildTrack(def)));
  const plan = trackPlan(track);
  const { x, y, width, height } = plan.viewBox;
  const node = document.createElement('figure');
  node.className = 'plan';
  // Every value below is a number or comes from the plan builder, never from the player.
  node.innerHTML = `<svg viewBox="${x} ${y} ${width} ${height}" role="img">
    <path class="verge" d="${plan.line}" stroke-width="${def.width + 0.5}"/>
    <path class="road" d="${plan.line}" stroke-width="${def.width}"/>
    <path class="jump" d="${plan.jumps}"/>
    <path class="pit" d="${plan.pit}"/>
    <path class="line" d="${plan.startLine}"/>
    <path class="arrow" d="${plan.arrow}"/>
    <rect class="stand" x="${plan.stand.x - 2}" y="${plan.stand.y - 0.4}" width="4" height="0.8"/>
  </svg>`;
  node.querySelector('svg')?.setAttribute('aria-label', `Plan of ${def.name}`);
  return { node, track, length: track.center.length };
};

const waiting: { readonly def: TrackDef; readonly figure: HTMLElement }[] = [];
const drawNext = (): void => {
  const next = waiting.shift();
  if (!next) return;
  // Pages left in the meantime need nothing any more.
  if (next.figure.isConnected) next.figure.replaceWith(drawPlan(next.def).node);
  if (waiting.length > 0) window.setTimeout(drawNext, 20);
};

/** For a page with many plans: it opens at once, and tracks not built yet are drawn into it one after the other. */
export const planSoon = (def: TrackDef): HTMLElement => {
  if (built.has(def)) return drawPlan(def).node;
  const figure = document.createElement('figure');
  figure.className = 'plan';
  figure.innerHTML = '<svg aria-hidden="true"></svg>';
  waiting.push({ def, figure });
  if (waiting.length === 1) window.setTimeout(drawNext, 60);
  return figure;
};
