import { addStyles, el } from '@/shared';
import type { DragPass, Lane, Session } from '@/features/race';
import { LANE_LIGHTS } from '@/features/race';

const CSS = `
.strip { position: fixed; inset: 0; z-index: 2; container: strip / size; pointer-events: none; font-variant-numeric: tabular-nums; text-transform: uppercase; }
.strip[hidden], .strip [hidden] { display: none; }
.strip-board { position: absolute; top: max(10px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); width: min(620px, 96cqw); background: var(--panel); border-bottom: 2px solid var(--signal); border-radius: 2px; }
.strip-lane { min-width: 0; padding: 7px 14px 8px; }
.strip-lane:last-child { text-align: right; }
.strip-lane.is-own { box-shadow: inset 0 3px 0 var(--signal); }
.strip-name { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; font-weight: 700; color: var(--muted); }
.is-own .strip-name { color: inherit; }
.strip-main { display: block; min-height: 34px; font-size: 30px; font-weight: 800; line-height: 34px; white-space: nowrap; }
.strip-main.is-good { color: var(--good); }
.strip-main.is-bad { color: var(--bad); }
.strip-more { display: block; min-height: 18px; font-size: 14px; font-weight: 700; line-height: 18px; color: var(--muted); }
.strip-tree { display: grid; grid-template-columns: auto auto; align-content: center; gap: 4px 8px; padding: 7px 14px 8px; background: var(--ink); }
.strip-tree i { width: 15px; height: 15px; border-radius: 50%; background: currentColor; opacity: 0.16; }
.strip-tree i.is-on { opacity: 1; box-shadow: 0 0 10px currentColor; }
.strip-tree .amber { color: #ffa51e; } .strip-tree .green { color: #37e36f; } .strip-tree .red { color: #ff4a3a; }
.strip-hint { position: absolute; top: calc(max(10px, env(safe-area-inset-top)) + 118px); left: 50%; transform: translateX(-50%); width: max-content; max-width: 92cqw; padding: 4px 12px 5px; background: var(--panel); border-radius: 2px; font-size: 14px; font-weight: 700; letter-spacing: 0.04em; text-align: center; text-wrap: balance; }
@container strip (max-width: 700px) {
  .strip-lane { padding: 6px 9px; }
  .strip-main { font-size: 22px; }
  .strip-more { font-size: 12px; min-height: 36px; }
  .strip-name { font-size: 13px; }
  .strip-tree { padding: 6px 9px; }
}
@container strip (max-height: 480px) { .strip-tree { gap: 2px 8px; } .strip-tree i { width: 11px; height: 11px; } .strip-hint { top: calc(max(10px, env(safe-area-inset-top)) + 90px); } }
`;

/** Which lamps burn for a lane now. `amber` is -1 when none does. */
export const lampsOf = (lane: Lane, clock: number): { readonly amber: number; readonly green: boolean; readonly red: boolean } => {
  const left = lane.green - clock;
  const red = lane.foul === 'red';
  return { amber: left > 0 && !red ? LANE_LIGHTS.findLastIndex((at) => left <= at) : -1, green: left <= 0 && !red, red };
};

const REASON = { red: 'Red light', lane: 'Wrong lane' } as const;

export interface StripDisplay {
  update(visible: boolean): void;
  dispose(): void;
}

/** The start tree and both lanes' times over the picture. */
export const createStripDisplay = (session: Session, drag: DragPass, hint: string): StripDisplay => {
  addStyles('drag-night', CSS);
  const rows = ['amber', 'amber', 'amber', 'green', 'red'];
  const tree = el('div', { class: 'strip-tree', attrs: { 'aria-hidden': 'true' } });
  const lamps = rows.map((kind) => [0, 1].map(() => el('i', { class: kind })));
  tree.append(...lamps.flat());
  const sides = session.competitors.map((c) => {
    const main = el('b', { class: 'strip-main' });
    const more = el('span', { class: 'strip-more' });
    const node = el('div', { class: `strip-lane${c.entry.driver === 'ai' ? '' : ' is-own'}` }, el('span', { class: 'strip-name', text: `${c.entry.name}, ${c.spec.name}` }), main, more);
    return { c, main, more, node, shown: '' };
  });
  const [left, right] = sides;
  const note = el('div', { class: 'strip-hint', text: hint });
  const node = el('div', { class: 'strip', attrs: { 'aria-live': 'polite' } }, el('div', { class: 'strip-board' }, left?.node ?? '', tree, right?.node ?? ''), note);
  node.hidden = true;
  document.body.append(node);
  const lit = new Map<HTMLElement, boolean>();
  return {
    update: (visible) => {
      node.hidden = !visible;
      if (!visible) return;
      const { clock, lanes } = drag;
      note.hidden = hint === '' || clock > 0.6;
      const over = session.phase === 'finished';
      sides.forEach((side, i) => {
        const lane = lanes[i];
        if (!lane) return;
        const on = lampsOf(lane, clock);
        rows.forEach((kind, k) => {
          const lamp = lamps[k]?.[i];
          const now = kind === 'amber' ? on.amber === k : kind === 'green' ? on.green : on.red;
          if (!lamp || lit.get(lamp) === now) return;
          lit.set(lamp, now);
          lamp.classList.toggle('is-on', now);
        });
        const won = over && side.c.place === 1;
        const head = lane.foul ? REASON[lane.foul] : won ? 'Wins' : lane.elapsed !== null ? lane.elapsed.toFixed(3) : lane.reaction === null ? (clock < 0 && lane.green > 0.005 ? `+${lane.green.toFixed(2)} s` : '') : '';
        const parts = [
          ...(lane.reaction === null ? (clock < 0 && lane.green > 0.005 ? ['leaves later'] : []) : [`Reaction ${lane.reaction < 0 ? '-' : ''}${Math.abs(lane.reaction).toFixed(3)}`]),
          ...(lane.elapsed === null ? [] : [...(won || lane.foul ? [lane.elapsed.toFixed(3)] : []), `${Math.round((lane.speed ?? 0) * 3.6)} km/h`]),
        ];
        const text = `${head}|${parts.join('  /  ')}|${won}`;
        if (text === side.shown) return;
        side.shown = text;
        side.main.textContent = head;
        side.main.className = `strip-main${lane.foul ? ' is-bad' : won ? ' is-good' : ''}`;
        side.more.textContent = parts.join('  /  ');
      });
    },
    dispose: () => node.remove(),
  };
};
