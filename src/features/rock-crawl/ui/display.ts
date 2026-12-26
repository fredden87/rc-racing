import { addStyles, el, overlay } from '@/shared';
import type { CrawlFault, CrawlRun, Session } from '@/features/race';

const CSS = `
.crawl { position: fixed; inset: 0; z-index: 2; container: crawl / size; pointer-events: none; font-variant-numeric: tabular-nums; text-transform: uppercase; }
.crawl[hidden], .crawl [hidden] { display: none; }
.crawl-board { position: absolute; top: max(10px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); width: min(480px, 94cqw); background: var(--panel); border-bottom: 2px solid var(--signal); border-radius: 2px; text-align: center; }
.crawl-cell { padding: 6px 12px 7px; }
.crawl-cell + .crawl-cell { border-left: 1px solid var(--line); }
.crawl-cell small { display: block; font-size: 12px; font-weight: 700; letter-spacing: 0.12em; color: var(--muted); }
.crawl-cell b { font-size: 32px; font-weight: 800; line-height: 34px; }
.crawl-cell b i { font-size: 18px; font-style: normal; color: var(--muted); }
.crawl-cell.is-late b { color: var(--bad); }
.crawl-call { position: absolute; top: calc(max(10px, env(safe-area-inset-top)) + 80px); left: 50%; transform: translateX(-50%); width: max-content; max-width: 92cqw; padding: 5px 14px 6px; background: var(--panel); border-radius: 2px; font-size: 15px; font-weight: 700; letter-spacing: 0.04em; text-align: center; text-wrap: balance; }
.crawl-call.is-bad { border-left: 4px solid var(--bad); font-size: 20px; }
@container crawl (max-height: 480px) { .crawl-cell b { font-size: 24px; line-height: 26px; } .crawl-call { top: calc(max(10px, env(safe-area-inset-top)) + 62px); } }
`;

/** What the judge calls out. */
export const FAULTS: Readonly<Record<CrawlFault['kind'], string>> = {
  reverse: 'Reverse',
  marker: 'Post touched',
  rollover: 'Rolled over',
  hand: 'Set back by hand',
  boundary: 'Off the course',
  unreached: 'Gate not reached',
};
/** Seconds a call stays up. */
const CALL = 2.2;
const LATE = 30;

export interface CrawlDisplay {
  update(visible: boolean): void;
  dispose(): void;
}

/** Gates, points and the clock, and what the judge has just seen. */
export const createCrawlDisplay = (session: Session, run: CrawlRun, hint: string): CrawlDisplay => {
  addStyles('rock-crawl', CSS);
  const cell = (label: string): { box: HTMLElement; value: HTMLElement } => {
    const value = el('b');
    return { box: el('div', { class: 'crawl-cell' }, el('small', { text: label }), value), value };
  };
  const [gate, points, clock] = [cell('Gate'), cell('Points'), cell('Time left')];
  const call = el('div', { class: 'crawl-call', attrs: { 'aria-live': 'polite' } });
  const node = el('div', { class: 'crawl' }, el('div', { class: 'crawl-board' }, gate.box, points.box, clock.box), call);
  node.hidden = true;
  overlay().append(node);
  let shown = '';
  const gates = session.track.course?.gates ?? [];
  /** When the car was last between the posts of a gate whose turn has not come. */
  let early = -CALL;
  return {
    update: (visible) => {
      node.hidden = !visible;
      if (!visible) return;
      const fault = run.faults.at(-1);
      const fresh = fault && session.time - fault.at < CALL ? fault : null;
      const me = session.player?.car.position;
      if (me && session.phase === 'racing' && gates.some((g, i) => i > run.cleared.length && Math.hypot(g.x - me.x, g.z - me.z) < g.half * 0.7)) early = session.time;
      const text = fresh ? `${FAULTS[fresh.kind]}: +${fresh.points}` : session.phase === 'finished' ? (session.player?.finished ? 'Through the last gate' : 'Time is up') : session.time - early < CALL ? `Gate ${run.cleared.length + 1} comes first` : session.time < 9 ? hint : '';
      const left = Math.ceil(run.left);
      const next = Math.min(run.gates, run.cleared.length + 1);
      const key = `${next}|${run.points}|${left}|${text}`;
      if (key === shown) return;
      shown = key;
      gate.value.replaceChildren(String(next), el('i', { text: `/${run.gates}` }));
      points.value.textContent = String(run.points);
      clock.value.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      clock.box.classList.toggle('is-late', left <= LATE);
      call.hidden = text === '';
      call.textContent = text;
      call.classList.toggle('is-bad', fresh !== null);
    },
    dispose: () => node.remove(),
  };
};
