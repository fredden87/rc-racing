import { addStyles, clamp, el, overlay } from '@/shared';
import type { Session } from '@/features/race';
import type { DutyNote } from '../duty';
import { FAULT, MARKS, tallyOf } from '../duty';
import type { Label } from '../labels';
import { freePlace } from '../labels';
import type { DutyScene, Wish } from '../view/layer';

const CSS = `
.duty { position: fixed; inset: 0; z-index: 2; container: duty / size; touch-action: none; user-select: none; -webkit-user-select: none; font-variant-numeric: tabular-nums; text-transform: uppercase;
  --edge-t: max(10px, env(safe-area-inset-top)); --edge-l: max(10px, env(safe-area-inset-left)); --edge-r: max(10px, env(safe-area-inset-right)); --edge-b: max(10px, env(safe-area-inset-bottom)); }
.duty[hidden], .duty [hidden] { display: none; }
.duty-box { position: absolute; background: var(--panel); border-radius: 2px; }
.duty-label { font-size: 11px; font-weight: 700; letter-spacing: 0.12em; color: var(--muted); }
.duty-score { top: var(--edge-t); left: var(--edge-l); display: flex; gap: 16px; padding: 5px 14px 6px 11px; border-left: 3px solid var(--signal); }
.duty-score div { display: flex; flex-direction: column; }
.duty-score b { font-size: 26px; font-weight: 800; line-height: 1.05; }
.duty-clock { top: var(--edge-t); left: 50%; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; min-width: 118px; padding: 3px 16px 4px; border-bottom: 2px solid var(--signal); }
.duty-clock b { font-size: 32px; font-weight: 800; line-height: 1.05; }
.duty-call { position: absolute; top: clamp(76px, 15cqh, 170px); left: 50%; transform: translateX(-50%); padding: 4px 18px 6px; width: max-content; max-width: 92cqw; background: var(--panel); border-radius: 2px;
  font-size: clamp(18px, 3.6cqh, 28px); font-weight: 800; letter-spacing: 0.04em; text-align: center; text-wrap: balance; }
.duty-call.is-good { color: var(--good); }
.duty-call.is-bad { color: var(--bad); }
.duty-hint { bottom: var(--edge-b); left: 50%; transform: translateX(-50%); padding: 5px 14px; width: max-content; max-width: 92cqw; font-size: 15px; font-weight: 700; text-align: center; text-wrap: balance; }
.duty-pause { position: absolute; top: var(--edge-t); right: var(--edge-r); min-width: 64px; min-height: 44px; font: 800 13px var(--font); letter-spacing: 0.08em; text-transform: uppercase; color: var(--paper); background: var(--panel); border: 1px solid var(--line); border-radius: 2px; cursor: pointer; }
/* A car that waits: its number, and how long it has. */
.duty-tag { position: absolute; left: 0; top: 0; width: 46px; margin: -52px 0 0 -23px; padding: 1px 0 3px; pointer-events: none; will-change: transform; text-align: center; background: var(--paper); color: var(--ink); font-size: 20px; font-weight: 800; line-height: 1.15; border-radius: 2px; }
.duty-tag::after { content: ''; position: absolute; left: 50%; top: 100%; margin-left: -7px; border: 7px solid transparent; border-top-color: var(--paper); border-bottom: 0; }
/* Out of the picture: the point goes round the tag to the side where to run. */
.duty-tag.is-edge::after { top: 50%; margin-top: -4px; transform: rotate(var(--turn)) translateY(34px); }
.duty-tag.is-spot.is-edge::after { transform: rotate(var(--turn)) translateY(calc(26px + 30px * var(--aside))); }
.duty-tag i { display: block; height: 4px; margin: 1px 5px 0; background: rgb(0 0 0 / 0.18); }
.duty-tag i::before { content: ''; display: block; height: 100%; width: 100%; background: var(--ink); transform: scaleX(var(--left)); transform-origin: left; }
.duty-tag.is-urgent { background: var(--signal); }
.duty-tag.is-urgent::after { border-top-color: var(--signal); }
.duty-tag.is-spot { width: 92px; margin-left: -46px; font-size: 15px; background: var(--signal); }
.duty-tag.is-spot::after { border-top-color: var(--signal); }
.duty-tag.is-spot i { display: none; }
@container duty (max-width: 560px) { .duty-score { top: calc(var(--edge-t) + 62px); } .duty-call { top: 146px; } }
`;

export interface DutyDisplay {
  update(dt: number, visible: boolean): void;
  dispose(): void;
}

const minutes = (seconds: number): string => `${Math.floor(Math.ceil(seconds) / 60)}:${String(Math.ceil(seconds) % 60).padStart(2, '0')}`;

const wordsOf = (note: DutyNote, number: number): { readonly text: string; readonly tone: string } =>
  note.kind === 'back'
    ? { text: `${note.word}: car ${number} back in ${note.seconds.toFixed(1)} s  +${note.points}`, tone: note.points === MARKS[2].points ? '' : 'is-good' }
    : note.kind === 'late'
      ? { text: `The posts see to car ${number}`, tone: 'is-bad' }
      : note.kind === 'boots'
        ? { text: `Car ${number} hit your boots  -${FAULT}`, tone: 'is-bad' }
        : { text: `Car ${number} set down in the way  -${FAULT}`, tone: 'is-bad' };

/** What a marshal has to know: who waits, for how long, where the car in their hands belongs, and the clock. */
export const createDisplay = (session: Session, scene: DutyScene, wish: Wish, patience: number, controls: () => string, pause: () => void): DutyDisplay => {
  addStyles('marshal-duty', CSS);
  const { duty } = scene;
  const number = (i: number): number => session.competitors[i]?.entry.look.number ?? 0;
  const points = el('b', { text: '0' });
  const back = el('b', { text: '0' });
  const score = el(
    'div',
    { class: 'duty-box duty-score' },
    el('div', {}, el('span', { class: 'duty-label', text: 'Points' }), points),
    el('div', {}, el('span', { class: 'duty-label', text: 'Cars back' }), back),
  );
  const clock = el('b');
  const call = el('div', { class: 'duty-call', attrs: { 'aria-live': 'polite' } });
  call.hidden = true;
  const hint = el('div', { class: 'duty-box duty-hint' });
  const stop = el('button', { class: 'duty-pause', text: 'Pause', type: 'button', onclick: () => {
    stop.blur();
    pause();
  } });
  const tags = session.competitors.map((c) => {
    const bar = el('i');
    const node = el('div', { class: 'duty-tag', attrs: { 'aria-hidden': 'true' } }, String(number(c.index)), bar);
    node.hidden = true;
    return node;
  });
  const spotTag = el('div', { class: 'duty-tag is-spot', text: 'Set down', attrs: { 'aria-hidden': 'true' } });
  spotTag.hidden = true;
  const node = el('div', { class: 'duty' }, score, el('div', { class: 'duty-box duty-clock' }, el('span', { class: 'duty-label', text: "Beginners' heat" }), clock), call, hint, stop, ...tags, spotTag);
  node.hidden = true;
  overlay().append(node);

  let finger: number | null = null;
  const move = (e: PointerEvent): void => {
    if (e.pointerId === finger) wish.point = { x: (e.clientX / window.innerWidth) * 2 - 1, y: 1 - (e.clientY / window.innerHeight) * 2 };
  };
  const lift = (e: PointerEvent): void => {
    if (e.pointerId !== finger) return;
    finger = null;
    wish.point = null;
  };
  node.addEventListener('pointerdown', (e) => {
    if (e.target === stop) return;
    e.preventDefault();
    finger = e.pointerId;
    node.setPointerCapture(e.pointerId);
    move(e);
  });
  node.addEventListener('pointermove', move);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) node.addEventListener(type, lift);
  node.addEventListener('contextmenu', (e) => e.preventDefault());

  let told = 0;
  let toldFor = 0;
  const at = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
  /** The tags of this frame so far: the next one keeps off them. */
  const hung: Label[] = [];
  /** Puts a tag over a place, or at the edge of the picture on the side where it is. */
  const pin = (tag: HTMLElement, p: { readonly x: number; readonly y: number; readonly z: number }, wide: number): void => {
    const seen = scene.project(p, 0.35);
    const w = node.clientWidth;
    const h = node.clientHeight;
    const wantX = (0.5 + seen.x / 2) * w;
    const wantY = (0.5 - seen.y / 2) * h;
    const room = { x0: 56, x1: w - 56, y0: 122, y1: h - 56 };
    const inX = clamp(wantX, room.x0, room.x1);
    const inY = clamp(wantY, room.y0, room.y1);
    const edge = !seen.ahead || Math.abs(inX - wantX) > 1 || Math.abs(inY - wantY) > 1;
    const place = freePlace({ x: inX, y: inY, wide }, hung, room);
    hung.push(place);
    const { x, y } = place;
    tag.classList.toggle('is-edge', edge);
    if (edge) {
      // From the middle of the tag, which hangs above its place.
      const turn = Math.atan2(x - wantX, wantY - y + 32);
      tag.style.setProperty('--turn', `${turn.toFixed(2)}rad`);
      tag.style.setProperty('--aside', Math.abs(Math.sin(turn)).toFixed(2));
    }
    tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  };
  const write = (target: HTMLElement, value: string): void => {
    if (target.textContent !== value) target.textContent = value;
  };

  return {
    update: (dt, visible) => {
      node.hidden = !visible;
      if (!visible) {
        finger = null;
        wish.point = null;
        return;
      }
      const left = session.phase === 'racing' ? Math.max(0, session.config.limit.kind === 'time' ? session.config.limit.seconds - session.time : 0) : 0;
      write(clock, session.countdown > 0 ? 'Ready' : session.phase === 'finished' ? 'Flag' : left > 0 ? minutes(left) : 'Last lap');
      const tally = tallyOf(duty.notes);
      write(points, String(tally.points));
      write(back, String(tally.back));

      toldFor -= dt;
      if (duty.notes.length > told) {
        // Two at once: the later one is the news.
        told = duty.notes.length;
        const note = duty.notes[told - 1];
        if (note) {
          const { text, tone } = wordsOf(note, number(note.index));
          call.className = `duty-call ${tone}`;
          write(call, text);
          toldFor = 2.4;
        }
      }
      call.hidden = toldFor <= 0;

      hung.length = 0;
      const { holding } = duty;
      spotTag.hidden = holding === null;
      if (holding !== null) {
        session.spotOf(holding, at);
        pin(spotTag, at, 92);
      }
      let waiting = 0;
      session.competitors.forEach((c, i) => {
        const tag = tags[i];
        if (!tag) return;
        const wants = c.resetting === Infinity && !c.carried;
        tag.hidden = !wants;
        if (!wants) return;
        waiting++;
        tag.style.setProperty('--left', clamp(1 - c.waited / patience, 0, 1).toFixed(3));
        tag.classList.toggle('is-urgent', c.waited > MARKS[0].within);
        pin(tag, c.car.position, 46);
      });
      const early = tally.back === 0;
      write(
        hint,
        holding !== null
          ? early
            ? 'Take it to the ring. Look first: step in when nobody comes.'
            : ''
          : waiting > 0
            ? early
              ? 'Run to the car with the number over it.'
              : ''
            : early && duty.notes.length === 0
              ? `You are the marshal: ${controls()}. Stay off the track until a car needs you.`
              : '',
      );
      hint.hidden = hint.textContent === '';
    },
    dispose: () => {
      wish.point = null;
      node.remove();
    },
  };
};
