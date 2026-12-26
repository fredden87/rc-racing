export const GARAGE_STYLE = `
.garage { position: absolute; inset: 0; display: grid; grid-template-columns: minmax(0, 1fr) minmax(320px, 410px);
  grid-template-rows: auto minmax(0, 1fr); grid-template-areas: 'head panel' 'view panel'; color: var(--paper); font-variant-numeric: tabular-nums; }
.garage .g-head { grid-area: head; justify-self: start; display: flex; align-items: center; gap: 14px; margin: 12px; padding: 6px 14px 6px 6px;
  background: var(--panel); border-left: 3px solid var(--signal); }
.garage h1 { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; }
.garage .g-credits { color: var(--muted); text-transform: uppercase; letter-spacing: 0.1em; font-size: 13px; }
.garage .g-credits b { color: var(--paper); font-size: 19px; margin-right: 6px; }
.garage .g-view { grid-area: view; display: flex; flex-direction: column; align-items: center; min-height: 0; padding: 0 12px 12px; cursor: grab; touch-action: none; }
.garage .g-view:active { cursor: grabbing; }
.garage .g-stage { flex: 1; align-self: stretch; min-height: 60px; }
.garage .g-picker { display: flex; align-items: stretch; background: var(--panel); border-top: 3px solid var(--signal); max-width: 100%; }
.garage .g-picker .g-btn { border: 0; background: transparent; font-size: 30px; min-width: 48px; line-height: 1; }
.garage .g-title { min-width: 220px; padding: 6px 10px; text-align: center; }
.garage .g-class { font-size: 12px; letter-spacing: 0.22em; color: var(--muted); text-transform: uppercase; }
.garage .g-name { font-size: 32px; font-weight: 800; font-style: italic; text-transform: uppercase; line-height: 1.05; }
.garage .g-status { font-size: 12px; letter-spacing: 0.16em; text-transform: uppercase; color: var(--signal); }
.garage .g-power { display: flex; gap: 4px; padding: 4px; background: var(--panel); }
.garage .g-power .g-btn { min-width: 118px; }
.garage .g-panel { grid-area: panel; display: flex; flex-direction: column; min-height: 0; background: var(--panel); border-left: 1px solid var(--line); }
.garage .g-tabs { display: grid; grid-template-columns: repeat(3, 1fr); border-bottom: 1px solid var(--line); }
.garage .g-tabs .g-btn { border: 0; border-bottom: 3px solid transparent; border-radius: 0; background: transparent; color: var(--muted); }
.garage .g-tabs .g-btn[aria-selected='true'] { color: var(--paper); border-bottom-color: var(--signal); }
.garage .g-body :is(button, input) { scroll-margin-block: 48px; }
.garage .g-body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 14px 16px; }
.garage .g-body p { margin: 0 0 12px; }
.garage .g-note { color: var(--muted); font-size: 14px; }
.garage .g-log { margin-top: 18px; padding-top: 10px; border-top: 1px solid var(--line); font-size: 15px; }
.garage .g-log b { display: block; margin-bottom: 3px; font-size: 12px; letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted); }
.garage h2 { margin: 16px 0 8px; font-size: 12px; font-weight: 800; letter-spacing: 0.18em; text-transform: uppercase; color: var(--muted); }
.garage h2:first-child { margin-top: 0; }
.garage .g-actions { display: grid; grid-template-columns: 1.25fr 1fr; gap: 8px; padding: 10px 16px max(12px, env(safe-area-inset-bottom)); border-top: 1px solid var(--line); }
.garage .g-btn { font: inherit; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; min-height: 42px; padding: 6px 12px;
  background: var(--ink-2); color: var(--paper); border: 1px solid var(--line); border-radius: 2px; cursor: pointer; }
.garage .g-btn:hover:not(:disabled) { border-color: var(--signal); }
.garage .g-btn:disabled { opacity: 0.45; cursor: default; }
.garage .g-btn[aria-pressed='true'] { background: var(--paper); border-color: var(--paper); color: var(--ink); opacity: 1; }
.garage .g-btn.g-primary { background: var(--signal); border-color: var(--signal); color: var(--ink); }
.garage .g-btn:focus-visible, .garage .g-view:focus-visible, .garage input:focus-visible { outline: 2px solid var(--signal); outline-offset: 2px; }
.garage .g-stat { display: grid; grid-template-columns: 1fr auto auto; column-gap: 10px; align-items: baseline; margin-bottom: 10px; }
.garage .g-stat span { text-transform: uppercase; letter-spacing: 0.1em; font-size: 13px; }
.garage .g-stat b { font-size: 17px; }
.garage .g-delta { font-size: 13px; min-width: 52px; text-align: right; }
.garage .g-delta[data-better='true'] { color: var(--good); }
.garage .g-delta[data-better='false'] { color: var(--bad); }
.garage .g-bar { grid-column: 1 / -1; position: relative; height: 8px; margin-top: 3px; background: var(--ink-2); border: 1px solid var(--line); }
.garage .g-fill { position: absolute; top: 0; bottom: 0; left: 0; background: var(--paper); transition: width 0.45s cubic-bezier(0.2, 0.8, 0.2, 1); }
.garage .g-mark { position: absolute; top: -4px; bottom: -4px; width: 3px; margin-left: -1px; background: var(--signal); transition: left 0.45s; }
.garage .g-list { display: grid; gap: 6px; }
.garage .g-livery { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 10px; text-align: left; }
.garage .g-swatch { display: flex; width: 48px; height: 22px; border: 1px solid var(--line); }
.garage .g-swatch i { flex: 1; }
.garage .g-swatch i:first-child { flex: 2.4; }
.garage .g-price { font-size: 13px; color: var(--muted); }
.garage .g-btn[aria-pressed='true'] .g-price { color: var(--ink-2); }
.garage .g-buy { width: 100%; margin: 0 0 12px; }
.garage .g-colours { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 8px; }
.garage .g-colours label { display: grid; gap: 4px; font-size: 12px; letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted); }
.garage input[type='color'] { width: 100%; height: 40px; padding: 2px; background: var(--ink-2); border: 1px solid var(--line); border-radius: 2px; cursor: pointer; }
.garage .g-number { display: flex; gap: 6px; }
.garage input[type='number'] { width: 84px; font: inherit; font-size: 24px; font-weight: 800; text-align: center; background: var(--paper); color: var(--ink); border: 0; border-radius: 2px; }
.garage .g-tyres { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-bottom: 8px; }
.garage .g-masks { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 8px; }
.garage .g-masks .g-btn { padding: 6px 2px; font-size: 14px; letter-spacing: 0.04em; }
.garage .g-masks .g-locked:not([aria-pressed='true']) { color: var(--muted); border-style: dashed; }
.garage .g-tyres .g-btn { padding: 6px 4px; font-size: 14px; }
.garage input[type='range'] { width: 100%; accent-color: var(--signal); margin: 0 0 4px; min-height: 28px; }
.garage .g-scale { display: flex; justify-content: space-between; font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: var(--muted); }
@container ui (max-width: 760px) {
  .garage { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(230px, 46%) minmax(0, 1fr); grid-template-areas: 'head' 'view' 'panel'; }
  .garage .g-head { justify-self: stretch; margin: 0; }
  .garage .g-head .g-credits { margin-left: auto; }
  .garage .g-view { padding: 6px 8px; }
  .garage .g-title { min-width: 0; width: 210px; padding: 2px 6px; }
  .garage .g-name { font-size: 23px; }
  .garage .g-panel { border-left: 0; border-top: 1px solid var(--line); }
}
@container ui (max-height: 520px) and (min-width: 761px) {
  .garage .g-name { font-size: 22px; }
  .garage .g-head { margin: 4px 8px; }
}
`;
