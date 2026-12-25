import type { ResultRow } from '@/features/race';
import { addStyles, el, formatTime } from '@/shared';

const CSS = `
.podium { position: absolute; inset: auto 0 0 0; display: flex; justify-content: center; padding: 0 16px max(4vh, 14px); color: var(--paper); font-family: var(--font); text-transform: uppercase; letter-spacing: 0.04em; }
.podium-card { display: flex; align-items: stretch; gap: 18px; max-width: 100%; padding: 8px 10px 8px 16px; background: var(--panel); border-top: 2px solid var(--signal); }
.podium-row { display: flex; align-items: baseline; gap: 10px; padding: 4px 18px 4px 0; border-right: 1px solid var(--line); white-space: nowrap; }
.podium-place { font-size: 26px; font-weight: 800; line-height: 1; font-variant-numeric: tabular-nums; }
.podium-row.is-mine .podium-place, .podium-row.is-mine .podium-name { color: var(--signal); }
.podium-name { font-size: 17px; font-weight: 700; }
.podium-time { color: var(--muted); font-size: 14px; font-variant-numeric: tabular-nums; }
.podium button { font: 700 14px var(--font); text-transform: uppercase; letter-spacing: 0.08em; padding: 8px 18px; cursor: pointer; background: var(--signal); color: var(--ink); border: 1px solid var(--signal); border-radius: 2px; }
@media (max-width: 900px) {
  .podium-card { flex-wrap: wrap; justify-content: center; align-items: center; gap: 4px 14px; padding: 6px 12px 8px; }
  .podium-row { border: 0; padding: 0; gap: 7px; }
  .podium-place { font-size: 19px; } .podium-name { font-size: 14px; } .podium-time { display: none; }
}
`;

/** The names under the picture, and the way on to the result sheet. */
export const showCaption = (root: HTMLElement, rows: readonly ResultRow[], next: () => void): void => {
  addStyles('podium', CSS);
  const on = el('button', { text: 'Results', type: 'button', attrs: { 'data-main': '', 'data-key': 'podium-results' }, onclick: next });
  root.append(
    el(
      'div',
      { class: 'podium' },
      el(
        'div',
        { class: 'podium-card' },
        ...rows.map((r) =>
          el(
            'div',
            { class: r.isPlayer ? 'podium-row is-mine' : 'podium-row' },
            el('span', { class: 'podium-place', text: String(r.place) }),
            el('span', { class: 'podium-name', text: r.name }),
            el('span', { class: 'podium-time', text: r.time === null ? `${r.laps} laps` : `${r.laps} / ${formatTime(r.time, 1)}` }),
          ),
        ),
        on,
      ),
    ),
  );
};
