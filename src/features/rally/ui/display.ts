import { addStyles, el, overlay } from '@/shared';
import type { Note } from '../notes';

const CSS = `
.notes { position: fixed; inset: 0; z-index: 2; container: notes / size; pointer-events: none; font-variant-numeric: tabular-nums; text-transform: uppercase; }
.notes[hidden], .notes [hidden] { display: none; }
.notes-row { position: absolute; top: calc(max(10px, env(safe-area-inset-top)) + 72px); left: 50%; transform: translateX(-50%); display: flex; align-items: flex-start; gap: 6px; }
.notes-card { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; width: 66px; padding: 7px 4px 6px; background: var(--panel); border-radius: 2px; color: var(--muted); }
.notes-card.is-next { width: 104px; color: var(--paper); border-bottom: 2px solid var(--signal); }
.notes-card svg { width: 38px; height: 38px; }
.notes-card.is-next svg { width: 66px; height: 66px; }
.notes-card.is-slow.is-next svg { color: var(--signal); }
.notes-card b { font-size: 13px; font-weight: 800; line-height: 16px; letter-spacing: 0.04em; text-align: center; }
.notes-card.is-next b { font-size: 17px; line-height: 20px; }
.notes-split { position: absolute; top: calc(max(10px, env(safe-area-inset-top)) + 206px); left: 50%; transform: translateX(-50%); width: max-content; max-width: 92cqw; padding: 5px 14px 6px; background: var(--panel); border-left: 4px solid var(--good); border-radius: 2px; font-size: 18px; font-weight: 800; letter-spacing: 0.04em; }
.notes-split.is-behind { border-left-color: var(--bad); }
@container notes (max-height: 480px) {
  .notes-row { top: calc(max(10px, env(safe-area-inset-top)) + 58px); }
  .notes-card { width: 52px; padding: 4px 3px; }
  .notes-card.is-next { width: 76px; }
  .notes-card svg { width: 26px; height: 26px; }
  .notes-card.is-next svg { width: 40px; height: 40px; }
  .notes-card b { font-size: 11px; line-height: 13px; }
  .notes-card.is-next b { font-size: 13px; line-height: 15px; }
  .notes-split { top: calc(max(10px, env(safe-area-inset-top)) + 142px); font-size: 15px; }
}
`;

/** How far the arrow of each grade turns, degrees, and round what radius. */
const TURNS = [[180, 7], [118, 7], [92, 8], [70, 10], [50, 13], [32, 18], [16, 30]] as const;
const SIZE = 48;
const INSET = 7;

/** The way through a bend as a line from the bottom up, with its arrow head. */
const bendIcon = (side: number, grade: number): string => {
  const [turn, radius] = TURNS[grade] ?? TURNS[6];
  const points: [number, number][] = [[0, 0]];
  let [x, y, heading] = [0, 0, 0];
  const go = (far: number): void => {
    x += Math.sin(heading) * far;
    y -= Math.cos(heading) * far;
    points.push([x, y]);
  };
  go(grade === 0 ? 12 : 9);
  const steps = 12;
  const each = (turn * Math.PI) / 180 / steps;
  for (let i = 0; i < steps; i++) {
    heading -= (side * each) / 2;
    go(radius * each);
    heading -= (side * each) / 2;
  }
  go(5);
  const head = 5.5;
  const [tx, ty] = [x + Math.sin(heading) * head * 1.3, y - Math.cos(heading) * head * 1.3];
  const wing = (s: number): [number, number] => [x + Math.cos(heading) * head * s, y + Math.sin(heading) * head * s];
  const tip: [number, number][] = [[tx, ty], wing(1), wing(-1)];
  const all = [...points, ...tip];
  const [x0, x1] = [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0]))];
  const [y0, y1] = [Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))];
  const scale = Math.min(1.6, (SIZE - INSET * 2) / Math.max(x1 - x0, y1 - y0));
  const put = ([px, py]: readonly [number, number]): string => `${((px - (x0 + x1) / 2) * scale + SIZE / 2).toFixed(1)} ${((py - (y0 + y1) / 2) * scale + SIZE / 2).toFixed(1)}`;
  return `<path d="M${points.map(put).join('L')}" fill="none" stroke="currentColor" stroke-width="5.5"/><path d="M${tip.map(put).join('L')}Z" fill="currentColor"/>`;
};
const JUMP = '<path d="M4 40H20L32 24V40H44" fill="none" stroke="currentColor" stroke-width="5"/><path d="M26 15Q35 5 43 14" fill="none" stroke="currentColor" stroke-width="4"/>';
const ROLLERS = '<path d="M3 34Q8.500 20 14 34T25 34T36 34T47 34" fill="none" stroke="currentColor" stroke-width="5"/>';
const GROUND = '<path d="M5 34H43M5 24H30M24 14H43" fill="none" stroke="currentColor" stroke-width="5" stroke-dasharray="9 5"/>';
const iconOf = (n: Note): string => (n.kind === 'bend' ? bendIcon(n.side, n.grade) : n.kind === 'jump' ? JUMP : n.kind === 'rollers' ? ROLLERS : GROUND);
/** On the card the arrow says the side, so the words say how tight. */
const labelOf = (n: Note): string => {
  if (n.kind !== 'bend') return n.text.replace('caution, ', '');
  return `${n.grade === 0 ? 'hairpin' : `${n.long ? 'long ' : ''}${n.grade}`}${n.tightens ? ' tightens' : ''}`;
};

export interface NotesDisplay {
  /** The notes ahead, the next one first. */
  show(visible: boolean, notes: readonly Note[]): void;
  /** What the clock says at a timing gate against the quickest there so far. */
  split(gap: number, name: string): void;
  tick(dt: number): void;
  dispose(): void;
}
const CARDS = 3;
const SPLIT = 2.6;

export const createNotesDisplay = (): NotesDisplay => {
  addStyles('rally', CSS);
  const cards = Array.from({ length: CARDS }, (_, i) => {
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', `0 0 ${SIZE} ${SIZE}`);
    icon.setAttribute('aria-hidden', 'true');
    const label = el('b');
    return { node: el('div', { class: i === 0 ? 'notes-card is-next' : 'notes-card' }, icon, label), icon, label, shown: '' };
  });
  const gapNode = el('div', { class: 'notes-split', attrs: { 'aria-live': 'polite' } });
  gapNode.hidden = true;
  const node = el('div', { class: 'notes' }, el('div', { class: 'notes-row' }, ...cards.map((c) => c.node)), gapNode);
  node.hidden = true;
  overlay().append(node);
  let left = 0;
  return {
    show: (visible, notes) => {
      node.hidden = !visible;
      if (!visible) return;
      cards.forEach((card, i) => {
        const note = notes[i];
        card.node.hidden = !note;
        if (!note) return;
        const key = `${note.kind}${note.side}${note.grade}${note.text}`;
        if (key === card.shown) return;
        card.shown = key;
        // Drawn from numbers alone.
        card.icon.innerHTML = iconOf(note);
        card.label.textContent = labelOf(note);
        card.node.classList.toggle('is-slow', note.kind === 'bend' && note.grade <= 1);
      });
    },
    split: (gap, name) => {
      left = SPLIT;
      gapNode.hidden = false;
      gapNode.classList.toggle('is-behind', gap > 0);
      gapNode.textContent = `${gap > 0 ? '+' : '-'}${Math.abs(gap).toFixed(2)} ${name}`;
    },
    tick: (dt) => {
      if (left <= 0) return;
      left -= dt;
      if (left <= 0) gapNode.hidden = true;
    },
    dispose: () => node.remove(),
  };
};
