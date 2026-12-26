import { clamp01, isLight } from '@/shared';
import { paintOf } from '@/features/cars';
import type { Competitor, Session } from '@/features/race';
import { courseOf } from '@/features/vehicle-dynamics';
import { trackPlan } from '../plan';

export interface MiniMap {
  readonly node: HTMLElement;
  /** `pitCalled` lights the pit lane up: the driver has to go there. `splits` colour the lap by the time lost to a ghost in each part. */
  update(pitCalled: boolean, splits?: readonly (number | null)[] | null): void;
}

const svg = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Readonly<Record<string, string | number>>): SVGElementTagNameMap[K] => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  return node;
};

/** Less than this in one part is neither gained nor lost, s. */
const EVEN = 0.015;
/** Time won or lost in one part that shows in full colour, s. */
const FULL = 0.12;

/** The whole track with every car: rivals by paint and place, the player as an arrow on top. */
export const createMiniMap = (session: Session, me: Competitor): MiniMap => {
  const { track } = session;
  const { length } = track.center;
  const { width: road } = track.def;
  const plan = trackPlan(track);
  const { x, y, width, height } = plan.lapBox;
  const root = svg('svg', { viewBox: `${x} ${y} ${width} ${height}`, 'aria-hidden': 'true' });
  const lap = svg('path', { class: 'lap', d: plan.line, pathLength: 1, 'stroke-dasharray': '0 2' });
  const gains = svg('g', { class: 'gains' });
  const pit = svg('path', { class: 'pit', d: plan.pit });
  root.append(
    svg('path', { class: 'edge', d: plan.line, 'stroke-width': road + 0.7 }),
    ...(track.course ? [] : [pit]),
    svg('path', { class: 'track', d: plan.line, 'stroke-width': road - 0.1 }),
    svg('path', { class: 'jump', d: plan.jumps }),
    lap,
    gains,
    ...plan.gates.map((g) => svg('path', { class: 'gate', d: g.line })),
    ...plan.marks.map((m) => (m.line ? svg('path', { class: 'gate', d: m.line }) : svg('circle', { class: 'mark', cx: m.x, cy: m.y, r: 0.4 }))),
    svg('path', { class: 'line', d: plan.startLine }),
    svg('path', { class: 'arrow', d: plan.arrow }),
  );

  // Cars keep one size on screen, whatever the size of the track.
  const size = Math.max(width, height * 1.3) * 0.029;
  const dots = session.competitors
    .filter((c) => c !== me)
    .map((c) => {
      const { base } = paintOf(c.spec, c.entry.look);
      const node = svg('g', { class: isLight(base) ? 'car' : 'car is-dark' });
      const disc = svg('circle', { r: size });
      disc.style.fill = base;
      const place = svg('text', { 'font-size': size * 1.55, y: size * 0.54 });
      node.append(disc, place);
      return { c, node, place, u: NaN, v: NaN, shown: 0, off: false };
    });
  const own = { c: me, node: svg('path', { class: 'is-me', d: `M0 ${-size * 1.6}L${size * 1.1} ${size * 1.15}L0 ${size * 0.6}L${-size * 1.1} ${size * 1.15}Z` }) };
  // The player comes last and the leader before that, so that these two are never hidden.
  for (const d of dots) root.append(d.node);
  root.append(own.node);

  const node = document.createElement('div');
  node.className = 'hud-map hud-box';
  node.style.setProperty('--ratio', (width / height).toFixed(3));
  node.append(root);

  /** One piece of the lap for each split, and what it shows. */
  let pieces: { readonly node: SVGPathElement; shown: number | null }[] = [];
  const colour = (splits: readonly (number | null)[] | null): void => {
    root.classList.toggle('has-gains', splits !== null);
    if (!splits) return;
    if (pieces.length !== splits.length) {
      pieces = splits.map((_, i) => ({ node: svg('path', { d: plan.line, pathLength: 1, 'stroke-dasharray': `${1 / splits.length} 2`, 'stroke-dashoffset': -i / splits.length }), shown: null }));
      gains.replaceChildren(...pieces.map((p) => p.node));
    }
    pieces.forEach((p, i) => {
      const lost = splits[i] ?? null;
      if (lost === p.shown) return;
      p.shown = lost;
      p.node.setAttribute('class', lost === null ? '' : lost > EVEN ? 'is-slower' : lost < -EVEN ? 'is-faster' : 'is-even');
      p.node.style.opacity = lost === null || Math.abs(lost) <= EVEN ? '' : (0.45 + 0.55 * clamp01(Math.abs(lost) / FULL)).toFixed(2);
    });
  };

  let at = '';
  let driven = -1;
  let called = false;
  return {
    node,
    update: (pitCalled, splits = null) => {
      colour(splits);
      for (const d of dots) {
        const u = d.c.car.position.x * plan.flip;
        const v = d.c.car.position.z * plan.flip;
        // Leave the DOM alone until a car has visibly moved.
        if (!(Math.abs(u - d.u) < 0.06 && Math.abs(v - d.v) < 0.06)) {
          d.u = u;
          d.v = v;
          d.node.setAttribute('transform', `translate(${u.toFixed(2)} ${v.toFixed(2)})`);
        }
        if (d.c.place !== d.shown) {
          d.shown = d.c.place;
          d.place.textContent = String(d.c.place);
          if (d.c.place === 1) root.insertBefore(d.node, own.node);
        }
        const off = d.c.resetting > 0;
        if (off !== d.off) d.node.classList.toggle('is-off', (d.off = off));
      }
      {
        const { car, lap: laps, lapTime, progress } = own.c;
        const course = courseOf(car);
        const heading = (Math.atan2(Math.sin(course) * plan.flip, -Math.cos(course) * plan.flip) * 180) / Math.PI;
        const next = `translate(${(car.position.x * plan.flip).toFixed(2)} ${(car.position.z * plan.flip).toFixed(2)}) rotate(${heading.toFixed(0)})`;
        if (next !== at) own.node.setAttribute('transform', (at = next));
        // The part of this lap that counts: nothing yet behind the line, and no more past a missed gate.
        const done = lapTime === null ? 0 : clamp01(progress / length - laps);
        if (Math.abs(done - driven) > 0.002) {
          driven = done;
          lap.setAttribute('stroke-dasharray', `${done.toFixed(3)} 2`);
        }
      }
      if (pitCalled !== called) pit.classList.toggle('is-called', (called = pitCalled));
    },
  };
};
