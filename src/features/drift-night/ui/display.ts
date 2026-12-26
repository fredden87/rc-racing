import { addStyles, el, overlay } from '@/shared';
import type { View } from '@/shared/render';
import type { DriftRun, Session } from '@/features/race';
import { DRIFTING } from '@/features/race';
import type { DriftMark } from '@/features/tracks';

const CSS = `
.drift { position: fixed; inset: 0; z-index: 2; container: drift / size; pointer-events: none; font-variant-numeric: tabular-nums; text-transform: uppercase; }
.drift[hidden], .drift [hidden] { display: none; }
.drift-board { position: absolute; top: max(10px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); width: min(480px, 94cqw); background: var(--panel); border-bottom: 2px solid var(--signal); border-radius: 2px; text-align: center; }
.drift-cells { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
.drift-cell { padding: 6px 12px 5px; }
.drift-cell + .drift-cell { border-left: 1px solid var(--line); }
.drift-cell small { display: block; font-size: 12px; font-weight: 700; letter-spacing: 0.12em; color: var(--muted); }
.drift-cell b { font-size: 32px; font-weight: 800; line-height: 34px; }
.drift-cell b i { font-size: 18px; font-style: normal; color: var(--muted); }
.drift-cell.is-on b { color: var(--signal); }
.drift-marks { display: flex; gap: 4px; padding: 6px 8px 8px; border-top: 1px solid var(--line); }
.drift-mark { position: relative; flex: 1; height: 20px; background: rgb(255 255 255 / 0.1); font-size: 13px; font-weight: 800; line-height: 20px; overflow: hidden; }
.drift-mark.is-zone { flex: 2; }
.drift-mark.is-next { box-shadow: inset 0 0 0 2px var(--signal); }
.drift-mark i { position: absolute; inset: 0 auto 0 0; background: #2f8f5b; }
.drift-mark span { position: relative; }
.drift-near { height: 12px; margin: 7px 8px 8px; background: rgb(255 255 255 / 0.1); }
.drift-near i { display: block; height: 100%; background: #2f8f5b; }
.drift-call { position: absolute; top: calc(max(10px, env(safe-area-inset-top)) + 106px); left: 50%; transform: translateX(-50%); width: max-content; max-width: 92cqw; padding: 5px 14px 6px; background: var(--panel); border-radius: 2px; font-size: 20px; font-weight: 700; letter-spacing: 0.04em; text-align: center; text-wrap: balance; }
.drift-call.is-hint { font-size: 15px; }
.drift-call.is-bad { border-left: 4px solid var(--bad); }
@container drift (max-height: 480px) { .drift-cell b { font-size: 24px; line-height: 26px; } .drift-mark { height: 16px; line-height: 16px; font-size: 12px; } .drift-call { top: calc(max(10px, env(safe-area-inset-top)) + 90px); font-size: 16px; } }
`;

const MARK_CALL = 1.2;
const LAP_CALL = 2.8;

export interface DriftDisplay {
  marked(mark: number, score: number): void;
  lapped(): void;
  update(visible: boolean): void;
  dispose(): void;
}

/** What a mark is called: points and zones share their numbers with the paint on the ground. */
export const markName = (mark: Pick<DriftMark, 'kind'>, i: number): string => `${mark.kind === 'clip' ? 'Point' : 'Zone'} ${i + 1}`;
const PRAISE = [
  [0.95, 'perfect'],
  [0.7, 'good'],
  [0.35, 'too far off'],
  [0, 'missed'],
] as const;

/** Lap, angle and best lap, one box for every mark, and what the judges say. */
export const createDriftDisplay = (session: Session, run: DriftRun, hint: string, view: View): DriftDisplay => {
  addStyles('drift-night', CSS);
  const cell = (label: string): { box: HTMLElement; value: HTMLElement } => {
    const value = el('b');
    return { box: el('div', { class: 'drift-cell' }, el('small', { text: label }), value), value };
  };
  const { twin } = run;
  const chasing = twin !== null && !twin.leads;
  const [lap, angle, best] = [cell('Lap'), cell('Angle'), cell(chasing ? 'Close' : twin ? 'Points' : 'Best lap')];
  const marks = session.track.marks ?? [];
  const boxes = marks.map((m, i) => {
    const fill = el('i');
    return { fill, node: el('div', { class: m.kind === 'zone' ? 'drift-mark is-zone' : 'drift-mark' }, fill, el('span', { text: String(i + 1) })) };
  });
  const closeness = el('i');
  const call = el('div', { class: 'drift-call', attrs: { 'aria-live': 'polite' } });
  const node = el('div', { class: 'drift' }, el('div', { class: 'drift-board' }, el('div', { class: 'drift-cells' }, lap.box, angle.box, best.box), el('div', { class: 'drift-marks' }, ...boxes.map((b) => b.node))), call);
  // A chaser has the other car to look at, not the marks.
  if (chasing) node.querySelector('.drift-marks')?.replaceWith(el('div', { class: 'drift-near' }, closeness));
  node.hidden = true;
  overlay().append(node);
  let shown = '';
  let said = { text: '', bad: false, until: 0 };
  let spoiled = false;
  let framed: View['frame'] | null = null;
  return {
    marked: (i, score) => {
      const m = marks[i];
      // What the judges say about a whole lap stays up for its time.
      if (!m || spoiled || (said.until > session.time && said.text.startsWith('Lap'))) return;
      said = { text: `${markName(m, i)}: ${PRAISE.find(([from]) => score >= from)?.[1] ?? 'missed'}`, bad: false, until: session.time + MARK_CALL };
    },
    lapped: () => {
      const l = run.laps.at(-1);
      if (l) said = { text: l.spoiled ? `Lap ${run.laps.length}: nothing for a ${l.spoiled === 'spin' ? 'spin' : 'helping hand'}` : `Lap ${run.laps.length}: ${l.points} points`, bad: l.spoiled !== null, until: session.time + LAP_CALL };
    },
    update: (visible) => {
      node.hidden = !visible;
      if (!visible) return;
      if (view.frame !== framed) {
        framed = view.frame;
        const { left, top, width, height } = framed;
        node.style.inset = `${top * 100}% ${(1 - left - width) * 100}% ${(1 - top - height) * 100}% ${left * 100}%`;
      }
      const { now } = run;
      if (now?.spoiled && !spoiled) said = { text: now.spoiled === 'spin' ? 'Spin: this lap is worth nothing' : 'Hand on the car: this lap is worth nothing', bad: true, until: session.time + LAP_CALL };
      spoiled = (now?.spoiled ?? null) !== null;
      const degrees = Math.round((Math.abs(run.across) * 180) / Math.PI);
      const talking = said.until > session.time || (session.phase === 'finished' && said.text !== '');
      const text = talking ? said.text : run.laps.length === 0 && session.time < 7 ? hint : '';
      const scores = now?.marks ?? marks.map(() => null);
      const at = Math.min(run.of, run.laps.length + 1);
      const near = chasing ? Math.round((twin?.near ?? 0) * 100) : 0;
      const key = `${near}|${at}|${degrees}|${run.points}|${run.laps.length}|${text}|${scores.join()}`;
      if (key === shown) return;
      shown = key;
      lap.value.replaceChildren(String(at), el('i', { text: `/${run.of}` }));
      angle.value.textContent = `${degrees}°`;
      angle.box.classList.toggle('is-on', Math.abs(run.across) > DRIFTING);
      if (chasing) {
        best.value.replaceChildren(String(near), el('i', { text: '%' }));
        closeness.style.width = `${near}%`;
      } else best.value.textContent = run.laps.length > 0 ? String(twin ? (run.laps.at(-1)?.points ?? 0) : run.points) : '-';
      const next = scores.findIndex((s) => s === null);
      boxes.forEach((b, i) => {
        b.fill.style.width = `${Math.round((scores[i] ?? 0) * 100)}%`;
        b.node.classList.toggle('is-next', i === next);
      });
      call.hidden = text === '';
      call.textContent = text;
      call.classList.toggle('is-bad', talking && said.bad);
      call.classList.toggle('is-hint', !talking);
    },
    dispose: () => node.remove(),
  };
};
