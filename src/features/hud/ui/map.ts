import { clamp01 } from '@/shared';
import { paintOf } from '@/features/cars';
import type { Session } from '@/features/race';
import { trackPlan } from '../plan';

export interface MiniMap {
  readonly node: HTMLElement;
  /** `pitCalled` lights the pit lane up: the driver has to go there. */
  update(pitCalled: boolean): void;
}

const svg = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Readonly<Record<string, string | number>>): SVGElementTagNameMap[K] => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  return node;
};

/** Dark lettering on light paint and the other way round. */
const isLight = (hex: string): boolean => {
  const n = Number.parseInt(hex.slice(1), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 128;
};

/** The whole track with every car: rivals by paint and place, the player as an arrow on top. */
export const createMiniMap = (session: Session): MiniMap => {
  const { track } = session;
  const { length } = track.center;
  const { width: road } = track.def;
  const plan = trackPlan(track);
  const { x, y, width, height } = plan.viewBox;
  const root = svg('svg', { viewBox: `${x} ${y} ${width} ${height}`, 'aria-hidden': 'true' });
  const lap = svg('path', { class: 'lap', d: plan.line, pathLength: 1, 'stroke-dasharray': '0 2' });
  const pit = svg('path', { class: 'pit', d: plan.pit });
  root.append(
    svg('path', { class: 'edge', d: plan.line, 'stroke-width': road + 0.7 }),
    pit,
    svg('path', { class: 'track', d: plan.line, 'stroke-width': road - 0.1 }),
    svg('path', { class: 'jump', d: plan.jumps }),
    lap,
    svg('path', { class: 'line', d: plan.startLine }),
    svg('path', { class: 'arrow', d: plan.arrow }),
    svg('rect', { class: 'stand', x: plan.stand.x - 2, y: plan.stand.y - 0.45, width: 4, height: 0.9 }),
  );

  // Cars keep one size on screen, whatever the size of the track.
  const size = Math.max(width, height * 1.3) * 0.029;
  const me = session.player;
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
  const own = me ? { c: me, node: svg('path', { class: 'is-me', d: `M0 ${-size * 1.6}L${size * 1.1} ${size * 1.15}L0 ${size * 0.6}L${-size * 1.1} ${size * 1.15}Z` }) } : null;
  // The player comes last and the leader before that, so that these two are never hidden.
  for (const d of dots) root.append(d.node);
  if (own) root.append(own.node);

  const node = document.createElement('div');
  node.className = 'hud-map hud-box';
  node.style.setProperty('--ratio', (width / height).toFixed(3));
  node.append(root);

  let at = '';
  let driven = -1;
  let called = false;
  return {
    node,
    update: (pitCalled) => {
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
          if (d.c.place === 1) root.insertBefore(d.node, own?.node ?? null);
        }
        const off = d.c.resetting > 0;
        if (off !== d.off) d.node.classList.toggle('is-off', (d.off = off));
      }
      if (own) {
        const { car, lap: laps, lapTime, progress } = own.c;
        const heading = (Math.atan2(Math.sin(car.yaw) * plan.flip, -Math.cos(car.yaw) * plan.flip) * 180) / Math.PI;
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
