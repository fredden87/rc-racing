import { addStyles, el, ordinal } from '@/shared';
import type { Rival } from '../contest';
import type { JumpNote, Judge } from '../tricks';

const CSS = `
.jam { position: fixed; inset: 0; z-index: 2; pointer-events: none; font-variant-numeric: tabular-nums; text-transform: uppercase;
  --edge-t: max(10px, env(safe-area-inset-top)); --edge-l: max(10px, env(safe-area-inset-left)); }
.jam[hidden], .jam [hidden] { display: none; }
.jam-score { position: absolute; top: var(--edge-t); left: var(--edge-l); min-width: 168px; padding: 5px 14px 7px 11px; background: var(--panel); border-left: 3px solid var(--signal); border-radius: 2px; }
.jam-label { display: block; font-size: 11px; font-weight: 700; letter-spacing: 0.12em; color: var(--muted); }
.jam-score > b { display: block; font-size: 34px; font-weight: 800; line-height: 1.05; }
.jam-next { display: flex; justify-content: space-between; gap: 14px; margin-top: 4px; padding-top: 4px; border-top: 1px solid var(--line); font-size: 14px; font-weight: 700; }
.jam-next span:first-child { color: var(--muted); }
/* Beside the clock: under it come the calls for a marshal, and straight ahead sit the judges. */
.jam-call { position: absolute; top: var(--edge-t); left: calc(50% + 67px); display: flex; flex-direction: column; align-items: flex-start; padding: 3px 16px 5px 13px; width: max-content; max-width: calc(50vw - 80px); background: var(--panel); border-radius: 2px; }
.jam-call b { white-space: nowrap; font-size: clamp(20px, 4vh, 28px); font-weight: 800; letter-spacing: 0.03em; line-height: 1.1; }
.jam-call b i { margin-left: 0.5em; font-style: normal; color: var(--good); }
.jam-call small { font-size: 13px; line-height: 1.3; font-weight: 700; letter-spacing: 0.06em; color: var(--muted); }
.jam-call.is-crash b { color: var(--bad); }
@media (max-height: 480px) { .jam-call { left: calc(50% + 56px); padding: 4px 12px 5px; } .jam-call small { font-size: 12px; } }
/* Upright phones: the score ends where the clock begins, and the call hangs below both. */
@media (max-width: 560px) {
  .jam-score { width: calc(50vw - 62px); min-width: 0; padding: 4px 8px 6px 7px; }
  .jam-label { letter-spacing: 0.02em; }
  .jam-next { gap: 6px; font-size: 13px; }
  .jam-next span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .jam-call { top: 132px; left: 50%; transform: translateX(-50%); align-items: center; max-width: 92vw; text-align: center; }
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
export const createJamDisplay = (judge: Judge, rivals: readonly Rival[]): JamDisplay => {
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
  document.body.append(node);
  let told = 0;
  let left = 0;
  let written = -1;
  let live = '';
  return {
    update: (dt, visible) => {
      node.hidden = !visible;
      if (!visible) return;
      if (written !== judge.score) {
        written = judge.score;
        score.textContent = String(judge.score);
        const ahead = rivals.filter((r) => r.score >= judge.score);
        label.textContent = `Freestyle, ${ordinal(ahead.length + 1)} of ${rivals.length + 1}`;
        const target = ahead.at(-1);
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
