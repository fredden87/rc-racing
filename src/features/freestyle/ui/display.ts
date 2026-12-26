import { addStyles, el, ordinal, overlay } from '@/shared';
import type { View } from '@/shared/render';
import type { Rival } from '../contest';
import type { JumpNote, Judge } from '../tricks';

const CSS = `
.jam { position: fixed; inset: 0; z-index: 2; container: jam / size; pointer-events: none; font-variant-numeric: tabular-nums; text-transform: uppercase;
  --edge-t: max(10px, env(safe-area-inset-top)); --edge-l: max(10px, env(safe-area-inset-left)); }
.jam[hidden], .jam [hidden] { display: none; }
.jam-score { position: absolute; top: var(--edge-t); left: var(--edge-l); min-width: 168px; padding: 5px 14px 7px 11px; background: var(--panel); border-left: 3px solid var(--signal); border-radius: 2px; }
.jam-label { display: block; font-size: 11px; font-weight: 700; letter-spacing: 0.12em; color: var(--muted); }
.jam-score > b { display: block; font-size: 34px; font-weight: 800; line-height: 1.05; }
.jam-next { display: flex; justify-content: space-between; gap: 14px; margin-top: 4px; padding-top: 4px; border-top: 1px solid var(--line); font-size: 14px; font-weight: 700; }
.jam-next span:first-child { color: var(--muted); }
/* Beside the clock: under it come the calls for a marshal, and straight ahead sit the judges. */
.jam-call { position: absolute; top: var(--edge-t); left: calc(50% + 67px); display: flex; flex-direction: column; align-items: flex-start; padding: 3px 16px 5px 13px; width: max-content; max-width: calc(50cqw - 80px); background: var(--panel); border-radius: 2px; }
.jam-call b { white-space: nowrap; font-size: clamp(20px, 4cqh, 28px); font-weight: 800; letter-spacing: 0.03em; line-height: 1.1; }
.jam-call b i { margin-left: 0.5em; font-style: normal; color: var(--good); }
.jam-call small { font-size: 13px; line-height: 1.3; font-weight: 700; letter-spacing: 0.06em; color: var(--muted); }
.jam-call.is-crash b { color: var(--bad); }
@container jam (max-height: 480px) { .jam-call { left: calc(50% + 56px); padding: 4px 12px 5px; } .jam-call small { font-size: 12px; } }
/* Upright phones and half a window: the score ends where the clock begins, and the call hangs below both. */
@container jam (orientation: portrait) and (max-width: 700px) {
  .jam-score { width: min(200px, calc(50cqw - 62px)); min-width: 0; padding: 4px 8px 6px 7px; }
  .jam-label { letter-spacing: 0.02em; }
  .jam-next { gap: 6px; font-size: 13px; }
  .jam-next span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .jam-call { top: 104px; left: 50%; transform: translateX(-50%); align-items: center; max-width: 92cqw; text-align: center; }
}
`;

export interface JamDisplay {
  update(dt: number, visible: boolean): void;
  dispose(): void;
}

/** What made a jump worth more or less than the trick alone. */
const why = (n: JumpNote): string => {
  if (n.kind === 'crashed') return `${n.name} ${n.wide ? 'beside the track' : 'not landed'}${n.run > 1 ? `  /  row of ${n.run} over` : ''}`;
  return [
    `${n.air.toFixed(1)} s in the air`,
    n.clean ? 'clean' : 'rough landing',
    n.shown > 0 ? (n.shown === 1 ? 'seen before on this ramp' : `seen ${n.shown} times on this ramp`) : 'new',
    ...(n.run > 0 ? [`${n.run + 1} in a row`] : []),
  ].join('  /  ');
};

/** Score, the rival to beat next, and what the judges say to each jump. */
export const createJamDisplay = (judge: Judge, view: View, title: string, rivals: readonly Pick<Rival, 'name' | 'score'>[]): JamDisplay => {
  addStyles('freestyle', CSS);
  const score = el('b', { text: '0' });
  const label = el('span', { class: 'jam-label' });
  const nextName = el('span');
  const nextScore = el('span');
  const next = el('div', { class: 'jam-next' }, nextName, nextScore);
  const head = el('b');
  const note = el('small');
  const call = el('div', { class: 'jam-call', attrs: { 'aria-live': 'polite' } }, head, note);
  call.hidden = true;
  const node = el('div', { class: 'jam' }, el('div', { class: 'jam-score' }, label, score, next), call);
  node.hidden = true;
  overlay().append(node);
  let told = 0;
  let left = 0;
  let written = -1;
  let live = '';
  let framed: View['frame'] | null = null;
  return {
    update: (dt, visible) => {
      node.hidden = !visible;
      if (!visible) return;
      if (view.frame !== framed) {
        framed = view.frame;
        const { left: from, top, width, height } = framed;
        node.style.inset = `${top * 100}% ${(1 - from - width) * 100}% ${(1 - top - height) * 100}% ${from * 100}%`;
      }
      // A friend's score moves as well.
      const sum = judge.score + (rivals[0]?.score ?? 0) * 1e6;
      if (written !== sum) {
        written = sum;
        score.textContent = String(judge.score);
        const ahead = rivals.filter((r) => r.score > judge.score || (r.score === judge.score && rivals.length > 1));
        label.textContent = `${title}, ${ordinal(ahead.length + 1)} of ${rivals.length + 1}`;
        // Alone with a friend, the friend is always worth watching.
        const target = ahead.at(-1) ?? (rivals.length === 1 ? rivals[0] : undefined);
        nextName.textContent = target ? target.name : 'You lead';
        nextScore.textContent = target ? String(target.score) : '';
      }
      left -= dt;
      const before = told;
      const last = judge.notes[judge.notes.length - 1];
      if (last && judge.notes.length > told) {
        told = judge.notes.length;
        left = 2.6;
        call.classList.toggle('is-crash', last.kind === 'crashed');
        head.replaceChildren(last.kind === 'crashed' ? (last.wide ? 'Wide' : 'Crash') : last.name, ...(last.kind === 'landed' ? [el('i', { text: `+${last.points}` })] : []));
        note.textContent = why(last);
      }
      // In the air: what it is worth calling already.
      const { flight } = judge;
      const now = flight && flight.counted > 0 ? flight.name : '';
      if (now !== live) {
        live = now;
        if (now) {
          left = 0;
          call.classList.remove('is-crash');
          head.replaceChildren(now);
          note.textContent = 'Let go and land it';
        } else if (judge.notes.length === before) left = 0.8; // Down, and the judges are still looking.
      }
      call.hidden = left <= 0 && !live;
    },
    dispose: () => node.remove(),
  };
};
