import { paintOf } from '@/features/cars';
import type { Competitor, Session } from '@/features/race';
import { trackPlan } from '../plan';

export interface MiniMap {
  readonly node: HTMLElement;
  update(): void;
}

const svg = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Readonly<Record<string, string | number>>): SVGElementTagNameMap[K] => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  return node;
};

/** The whole track with every car, the player on top. */
export const createMiniMap = (session: Session): MiniMap => {
  const plan = trackPlan(session.track);
  const { x, y, width, height } = plan.viewBox;
  const root = svg('svg', { viewBox: `${x} ${y} ${width} ${height}`, 'aria-hidden': 'true' });
  root.append(
    svg('path', { class: 'track', d: plan.line, 'stroke-width': session.track.def.width * 0.62 }),
    svg('path', { class: 'pit', d: plan.pit }),
    svg('path', { class: 'line', d: plan.startLine }),
    svg('path', { class: 'arrow', d: plan.arrow }),
    svg('rect', { class: 'stand', x: plan.stand.x - 1.6, y: plan.stand.y - 0.35, width: 3.2, height: 0.7 }),
  );
  const radius = Math.max(width, height) * 0.022;
  const me = session.player;
  const dot = (c: Competitor) => {
    const node = svg('circle', { r: c === me ? radius * 1.3 : radius });
    if (c === me) node.classList.add('is-me');
    else node.style.fill = paintOf(c.spec, c.entry.look).base;
    return { c, node, u: NaN, v: NaN };
  };
  // The player's dot is drawn last, so it is never hidden.
  const dots = [...session.competitors.filter((c) => c !== me), ...(me ? [me] : [])].map(dot);
  for (const d of dots) root.append(d.node);

  const node = document.createElement('div');
  node.className = 'hud-map hud-box';
  node.append(root);

  return {
    node,
    update: () => {
      for (const d of dots) {
        const u = d.c.car.position.x * plan.flip;
        const v = d.c.car.position.z * plan.flip;
        // Leave the DOM alone until a car has visibly moved.
        if (Math.abs(u - d.u) < 0.15 && Math.abs(v - d.v) < 0.15) continue;
        d.u = u;
        d.v = v;
        d.node.setAttribute('cx', u.toFixed(2));
        d.node.setAttribute('cy', v.toFixed(2));
      }
    },
  };
};
