export const BUILDER_CSS = `
.builder { position: absolute; inset: 0; display: grid; grid-template-columns: minmax(0, 1fr) minmax(290px, 25cqw); background: var(--ink); font-variant-numeric: tabular-nums; }
.tb-board { position: relative; min-height: 0; cursor: crosshair; }
.tb-board svg { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; }
.tb-board[data-over='point'] { cursor: grab; }
.tb-board[data-over='track'] { cursor: copy; }
.tb-board[data-over='drag'] { cursor: grabbing; }
.tb-board svg * { fill: none; vector-effect: none; }
.tb-board .fine { stroke: var(--line); stroke-width: 0.03; opacity: 0.45; }
.tb-board .coarse { stroke: var(--line); stroke-width: 0.09; opacity: 0.8; }
.tb-board svg > rect:nth-of-type(1) { fill: url(#tb-fine); }
.tb-board svg > rect:nth-of-type(2) { fill: url(#tb-coarse); }
.tb-board .verge { stroke: var(--paper); stroke-linejoin: round; }
.tb-board .road { stroke-linejoin: round; }
.tb-board .thread { stroke: var(--paper); stroke-width: 0.07; stroke-dasharray: 0.5 0.6; opacity: 0.55; }
.tb-board .pit { stroke: var(--paper); stroke-width: 0.3; stroke-linejoin: round; stroke-dasharray: 0.9 0.35; }
.tb-board .obstacle { stroke: var(--ink); opacity: 0.45; }
.tb-board .obstacle.on { stroke: var(--signal); opacity: 0.85; }
.tb-board .lip { stroke: var(--paper); stroke-width: 0.26; }
.tb-board .top { stroke: var(--paper); opacity: 0.28; }
.tb-board .hole { stroke: var(--ink); opacity: 0.75; }
.tb-board .start { stroke: var(--paper); stroke-width: 0.55; }
.tb-board .arrow { fill: var(--paper); }
.tb-board .stand { fill: var(--paper); }
.tb-board .sign { fill: var(--ink); font: 800 1.15px var(--font); letter-spacing: 0.12px; text-anchor: middle; }
.tb-board .point { fill: var(--ink); stroke: var(--paper); stroke-width: 0.16; }
.tb-board .point.on { fill: var(--signal); stroke: var(--ink); }
.tb-board .fault circle { stroke: var(--bad); stroke-width: 0.22; }
.tb-board .fault .tab { fill: var(--bad); }
.tb-board .fault text { fill: var(--ink); font: 800 1.35px var(--font); text-anchor: middle; }
.tb-key { position: absolute; left: 16px; bottom: 12px; margin: 0; padding: 6px 10px; background: var(--panel); color: var(--muted); font-size: 14px; pointer-events: none; }
.tb-head { position: absolute; top: 12px; left: 12px; display: flex; align-items: center; gap: 14px; padding: 6px 14px 6px 6px; background: var(--panel); border-left: 3px solid var(--signal); }
.tb-head h1 { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; }
.tb-panel { display: flex; flex-direction: column; min-height: 0; background: var(--panel); border-left: 1px solid var(--line); }
.tb-body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 14px 16px; }
.tb-body :is(button, input) { scroll-margin-block: 48px; }
.tb-body h2 { margin: 18px 0 8px; font-size: 13px; font-weight: 800; letter-spacing: 0.16em; text-transform: uppercase; color: var(--muted); }
.tb-body h2:first-child { margin-top: 0; }
.tb-body p { margin: 8px 0 0; font-size: 14px; color: var(--muted); }
.builder .btn { padding-inline: 10px; font-size: 15px; }
.tb-name { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 6px; }
.tb-name input { min-width: 0; font: inherit; font-size: 21px; font-weight: 800; text-align: center; background: var(--paper); color: var(--ink); border: 0; border-radius: 2px; }
.tb-row { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 6px; margin-top: 6px; }
.tb-two { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.tb-two + div { margin-top: 10px; }
.tb-slide { display: grid; grid-template-columns: 74px 1fr 52px; gap: 8px; align-items: center; font-size: 14px; }
.tb-slide input { width: 100%; min-height: 30px; margin: 0; accent-color: var(--signal); }
.tb-slide output { text-align: right; font-weight: 700; }
.tb-state { flex: none; padding: 10px 16px; border-top: 1px solid var(--line); max-height: 34%; overflow-y: auto; }
.tb-state b { font-size: 26px; font-weight: 900; font-style: italic; }
.tb-state span { margin-left: 10px; color: var(--good); font-weight: 700; }
.tb-state[data-faults='true'] span { color: var(--bad); }
.tb-state p { margin: 6px 0 0; font-size: 14px; }
.tb-state ol { margin: 6px 0 0; padding: 0; list-style: none; font-size: 14px; }
.tb-state li { display: grid; grid-template-columns: 20px 1fr; gap: 8px; margin-top: 4px; }
.tb-state li i { align-self: start; text-align: center; font-style: normal; font-weight: 800; background: var(--bad); color: var(--ink); }
.tb-actions { flex: none; display: grid; grid-template-columns: auto auto 1fr; gap: 6px; padding: 10px 16px max(12px, env(safe-area-inset-bottom)); border-top: 1px solid var(--line); }
.builder .tb-actions .btn-primary { font-size: 18px; }
@container ui (max-width: 760px) and (orientation: portrait) {
  .builder { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 46%) minmax(0, 1fr); }
  .tb-head { top: 0; left: 0; right: 0; }
  .tb-head h1 { font-size: 18px; }
  .tb-board svg { top: 54px; height: calc(100% - 54px); }
  .tb-panel { border-left: 0; border-top: 1px solid var(--line); }
  .tb-key { display: none; }
}
@container ui (max-height: 520px) {
  .tb-head { top: 0; left: 0; padding: 4px 10px 4px 4px; }
  .tb-head h1 { font-size: 16px; }
  .tb-key { display: none; }
  .tb-body { padding-block: 8px; }
  .tb-actions { padding-block: 6px; }
  .tb-state { padding-block: 6px; }
}
`;
