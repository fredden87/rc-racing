/** The timing board over the race. Panels are near-opaque so they read on bright clay and at night. */
export const HUD_CSS = `
.hud { position: fixed; inset: 0; z-index: 2; container: hud / size; pointer-events: none; font-variant-numeric: tabular-nums; text-transform: uppercase;
  --edge-t: max(10px, env(safe-area-inset-top)); --edge-b: max(10px, env(safe-area-inset-bottom));
  --edge-l: max(10px, env(safe-area-inset-left)); --edge-r: max(10px, env(safe-area-inset-right)); }
/* Two drivers: a rule of ink between the halves. */
.hud.is-half { box-shadow: 0 0 0 2px var(--ink); }
.hud[hidden], .hud [hidden], .hud.is-jam .hud-tl, .hud.is-jam .hud-times, .hud.is-strip :is(.hud-tl, .hud-top, .hud-times, .hud-map, .hud-calls), .hud.is-lesson .hud-map, .hud.is-lesson .hud-times, .hud.is-lesson .hud-call { display: none !important; }
.hud-marker { position: fixed; left: -13px; top: -20px; z-index: 1; width: 26px; height: 19px; pointer-events: none; will-change: transform; background: var(--ink); clip-path: polygon(0 0, 100% 0, 50% 100%); }
.hud-marker[hidden] { display: none; }
.hud-marker::after { content: ''; position: absolute; inset: 2px 4px 4px; background: var(--signal); clip-path: inherit; }
.hud-box { background: var(--panel); border-radius: 2px; }
.hud-label { font-size: 11px; font-weight: 700; letter-spacing: 0.12em; color: var(--muted); }

.hud-tl { position: absolute; top: var(--edge-t); left: var(--edge-l); display: flex; flex-direction: column; gap: 4px; align-items: flex-start; }
.hud-pos { display: flex; align-items: center; gap: 12px; padding: 4px 12px 4px 10px; border-left: 3px solid var(--signal); }
.hud-pos-n { font-size: 40px; font-weight: 800; line-height: 1; }
.hud-pos-n small { font-size: 18px; color: var(--muted); }
.hud-lap { display: flex; flex-direction: column; font-size: 20px; font-weight: 800; line-height: 1.1; }
.hud-penalty { color: var(--bad); font-size: 13px; }
.hud-order { list-style: none; margin: 0; padding: 3px 0; width: 188px; font-size: 14px; font-weight: 700; }
.hud-order li { display: grid; grid-template-columns: 14px 6px 1fr auto auto; gap: 6px; align-items: baseline; padding: 1px 8px; white-space: nowrap; }
.hud-order li.is-mate { box-shadow: inset 3px 0 0 var(--signal); }
.hud-team { display: flex; align-items: baseline; gap: 10px; width: 188px; box-sizing: border-box; padding: 4px 8px 3px; border-left: 3px solid var(--signal); font-size: 14px; font-weight: 700; }
.hud-team span:nth-child(2) { font-size: 18px; font-weight: 800; line-height: 1; }
.hud-team span:last-child { margin-left: auto; }
.hud-sponsor { display: grid; grid-template-columns: auto 1fr; gap: 2px 8px; align-items: baseline; width: 188px; box-sizing: border-box; padding: 5px 8px 4px; font-size: 14px; font-weight: 700; }
.hud-sponsor .hud-label { grid-column: 1 / -1; justify-self: start; padding: 1px 6px; border-radius: 1px; font-size: 10px; }
.hud-sponsor span:last-child { text-align: right; color: var(--muted); }
.hud-sponsor[data-state='on'] span:last-child { color: var(--good); }
.hud-sponsor[data-state='gone'] span:last-child { color: var(--bad); }
.hud-paint { align-self: center; height: 12px; border-radius: 1px; }
.hud-order li.is-me .hud-paint { box-shadow: 0 0 0 1px var(--ink); }
.hud-order li span:nth-child(3) { overflow: hidden; text-overflow: ellipsis; }
.hud-order li span:last-child { color: var(--muted); min-width: 36px; text-align: right; }
.hud-order .hud-stops { font-size: 11px; opacity: 0.75; }
.hud-order li.is-out { opacity: 0.45; }
.hud-order li.is-last span:first-child, .hud-order li.is-last span:last-child { color: var(--bad); }
.hud-order li.is-me { background: var(--signal); color: var(--ink); }
.hud-order li.is-me span:first-child, .hud-order li.is-me span:last-child { color: var(--ink); }

.hud-top { position: absolute; top: var(--edge-t); left: 50%; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 4px; }
.hud-clock { display: flex; flex-direction: column; align-items: center; padding: 3px 16px 4px; min-width: 118px; border-bottom: 2px solid var(--signal); }
.hud-clock-v { font-size: 32px; font-weight: 800; line-height: 1.05; white-space: nowrap; }
.hud-clock-v.is-late { color: var(--signal); }
.hud-ticker { max-width: min(520px, 92cqw); padding: 3px 10px; font-size: 13px; font-weight: 700; text-align: center; text-wrap: balance; }
.hud-ticker b { color: var(--signal); margin-right: 8px; letter-spacing: 0.1em; }

.hud-tr { position: absolute; top: var(--edge-t); right: var(--edge-r); display: flex; flex-direction: column; gap: 4px; align-items: flex-end; }
.hud-times { padding: 5px 10px; min-width: 156px; }
.hud-time { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; font-size: 19px; font-weight: 700; }
.hud-time.is-now { font-size: 26px; font-weight: 800; }
.hud-time b.is-faster { color: var(--good); }
.hud-time b.is-slower { color: var(--bad); }

.hud-duel { padding: 4px 10px; width: 232px; display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; gap: 1px 8px; }
.hud-duel-row { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; align-items: baseline; font-size: 14px; font-weight: 700; white-space: nowrap; }
.hud-duel-row b { font-size: 16px; text-align: right; }
.hud-duel-name { overflow: hidden; text-overflow: ellipsis; }
.hud-duel-trend { min-width: 58px; text-align: right; color: var(--muted); }
.hud-duel-trend.is-faster { color: var(--good); }
.hud-duel-trend.is-slower { color: var(--bad); }
/* Under the thumbs and in a small picture there is only room for the numbers, or none at all. */
.hud.has-touch :is(.hud-duel, .hud-sponsor) { display: none; }

.hud-beside { position: absolute; top: 34%; height: 32%; width: clamp(10px, 1.4cqw, 22px); opacity: 0; background: var(--signal); }
.hud-beside.is-left { left: 0; clip-path: polygon(0 0, 100% 22%, 100% 78%, 0 100%); }
.hud-beside.is-right { right: 0; clip-path: polygon(100% 0, 0 22%, 0 78%, 100% 100%); }

.hud-onair { position: absolute; right: var(--edge-r); bottom: var(--edge-b); display: flex; align-items: baseline; gap: 10px; padding: 5px 14px 6px; border-left: 3px solid var(--signal); font-size: 20px; font-weight: 700; }
.hud-onair b { font-size: 26px; font-weight: 900; font-style: italic; }

.hud-calls { position: absolute; top: clamp(100px, 18cqh, 190px); left: 50%; transform: translateX(-50%); width: min(460px, 92cqw);
  display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; }
.hud-call { padding: 4px 18px 6px; font-size: clamp(22px, 4.6cqh, 36px); font-weight: 800; letter-spacing: 0.04em; background: var(--panel); border-radius: 2px; }
.hud-call.is-count { font-size: clamp(64px, 14cqh, 132px); line-height: 1; min-width: 1.4em; background: transparent; text-shadow: 0 2px 0 var(--ink), 0 0 18px rgb(0 0 0 / 0.7); }
.hud-call.is-go { color: var(--signal); }
.hud-call.is-good { color: var(--good); }
.hud-call.is-bad { color: var(--bad); }
.hud-alert { padding: 5px 14px; font-size: 17px; font-weight: 700; border-left: 3px solid var(--signal); }
.hud-alert.is-urgent { background: var(--signal); color: var(--ink); border-left-color: var(--ink); }
.hud-progress { display: block; height: 4px; margin-top: 4px; background: var(--line); }
.hud-progress i { display: block; height: 100%; background: var(--signal); transform-origin: left; }
.is-urgent .hud-progress { background: rgb(0 0 0 / 0.2); }
.is-urgent .hud-progress i { background: var(--ink); }

.hud-map { --tall: clamp(112px, 24cqh, 226px); position: absolute; left: var(--edge-l); bottom: var(--edge-b); padding: 3px;
  width: min(clamp(170px, 21cqw, 320px), var(--tall) * var(--ratio)); aspect-ratio: var(--ratio); }
.hud-map svg { width: 100%; height: 100%; display: block; }
.hud-map .edge, .hud-map .track, .hud-map .lap, .hud-map .pit { fill: none; stroke-linejoin: round; }
.hud-map .edge { stroke: #96a09f; }
.hud-map .track { stroke: #3c474e; }
.hud-map .jump { fill: #7c8886; }
.hud-map .lap { stroke: var(--signal); stroke-width: 0.6; opacity: 0.85; }
.hud-map .has-gains .lap, .hud-map .gains path { display: none; }
.hud-map .has-gains .gains path[class^='is-'] { display: block; fill: none; stroke-width: 1.5; }
.hud-map .gains .is-even { stroke: var(--muted); }
.hud-map .gains .is-faster { stroke: var(--good); }
/* Wider as well as red, for eyes that do not tell the two colours apart. */
.hud-map .has-gains .gains .is-slower { stroke: var(--bad); stroke-width: 2.4; }
.hud-map .pit { stroke: var(--muted); stroke-width: 0.55; stroke-dasharray: 1.3 0.6; }
.hud-map .pit.is-called { stroke: var(--signal); stroke-width: 1.1; stroke-dasharray: none; animation: hud-blink 0.9s steps(2, jump-none) infinite; }
.hud-map .line { stroke: var(--paper); stroke-width: 0.6; }
.hud-map .mark { fill: var(--signal); }
.hud-map .gate { stroke: var(--signal); stroke-width: 0.35; }
.hud-map .arrow { fill: var(--paper); }
.hud-map .car circle { stroke: var(--ink); stroke-width: 0.3; }
.hud-map .car text { fill: var(--ink); font-weight: 800; text-anchor: middle; }
.hud-map .car.is-dark text { fill: var(--paper); }
.hud-map .car.is-off { animation: hud-blink 0.6s steps(2, jump-none) infinite; }
.hud-map .car.is-off circle { stroke: var(--bad); stroke-width: 0.7; }
.hud-map .is-me { fill: var(--signal); stroke: var(--paper); stroke-width: 0.45; stroke-linejoin: round; }
@keyframes hud-blink { from { opacity: 1; } to { opacity: 0.5; } }

.hud-gauge { position: absolute; right: var(--edge-r); bottom: var(--edge-b); width: 196px; padding: 6px 12px 8px; }
.hud-dial { position: relative; height: 112px; }
.hud-dial svg { display: block; width: 100%; height: 100%; }
.hud-dial path { fill: none; stroke-width: 9; }
.hud-dial .rail { stroke: var(--line); }
.hud-dial .rev { stroke: var(--paper); }
.hud-dial .rev.is-high { stroke: var(--signal); }
.hud-speed { position: absolute; inset: 30px 0 auto; text-align: center; font-size: 50px; font-weight: 800; line-height: 1; }
.hud-speed span + span { display: block; font-size: 11px; letter-spacing: 0.14em; color: var(--muted); }
.hud-gear { position: absolute; left: 0; right: 0; bottom: 0; text-align: center; font-size: 17px; font-weight: 800; }
.hud-power { position: absolute; left: 0; right: 0; bottom: 3px; text-align: center; }
.hud-row { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; font-size: 14px; font-weight: 700; margin-top: 5px; white-space: nowrap; }
.hud-bar { height: 7px; background: var(--line); margin-top: 3px; }
.hud-bar i { display: block; height: 100%; width: 100%; background: var(--paper); transform-origin: left; }
.hud-bar.is-low i { background: var(--signal); }
.hud-row.is-warn { color: var(--signal); }
.hud-row.is-hot { color: var(--bad); }

/* On-screen controls: thumbs at the two lower corners, the middle stays free for the car. */
.hud-touch-ui { position: absolute; inset: 0; pointer-events: none; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
.hud-touch-ui > * { position: absolute; pointer-events: auto; touch-action: none; }
.hud-steer { left: var(--edge-l); bottom: var(--edge-b); width: clamp(150px, 40cqw, 210px); height: clamp(120px, 24cqh, 160px);
  background: rgb(20 24 27 / 0.45); border: 2px solid rgb(243 238 227 / 0.55); border-radius: 3px; }
.hud-steer::before, .hud-steer::after { position: absolute; top: 50%; transform: translateY(-50%); font-size: 30px; font-weight: 800; color: var(--paper); }
.hud-steer::before { content: '<'; left: 12px; }
.hud-steer::after { content: '>'; right: 12px; }
.hud-knob { position: absolute; left: 50%; top: 8px; bottom: 8px; width: 44px; margin-left: -22px; background: var(--paper); opacity: 0.75; border-radius: 2px; }
.hud-drive { right: var(--edge-r); bottom: var(--edge-b); display: flex; gap: 6px; width: clamp(150px, 40cqw, 200px); height: clamp(120px, 28cqh, 170px); }
.hud-drive div { flex: 1; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 14px; font-size: 16px; font-weight: 800; letter-spacing: 0.08em;
  background: rgb(20 24 27 / 0.45); border: 2px solid rgb(243 238 227 / 0.55); border-radius: 3px; }
.hud-drive div.is-on { background: var(--signal); border-color: var(--signal); color: var(--ink); }
.hud-key { min-width: 54px; min-height: 42px; padding: 0 10px; background: var(--panel); color: var(--paper); border: 1px solid var(--line); border-radius: 3px;
  font: 800 13px var(--font); letter-spacing: 0.1em; text-transform: uppercase; }
.hud-key:active { background: var(--signal); color: var(--ink); }
.hud-marshal { left: calc(var(--edge-l) + clamp(150px, 40cqw, 210px) + 8px); bottom: var(--edge-b); }
.hud-cam { right: calc(var(--edge-r) + clamp(150px, 40cqw, 200px) + 8px); bottom: var(--edge-b); }
.hud-pause { right: calc(var(--edge-r) + clamp(150px, 40cqw, 200px) + 8px); bottom: calc(var(--edge-b) + 50px); }

/* With thumbs on screen the map and the gauge move up, under the boards. */
.hud.has-touch .hud-map { --tall: 116px; position: static; width: min(150px, var(--tall) * var(--ratio)); }
/* Too small there to read a number. */
.hud.has-touch .hud-map text { display: none; }
.hud.has-touch .hud-onair { bottom: calc(var(--edge-b) + clamp(120px, 28cqh, 170px) + 54px); }
.hud.has-touch .hud-gauge { position: static; width: 156px; padding: 4px 10px 6px; }
.hud.has-touch .hud-dial { height: 74px; }
.hud.has-touch .hud-dial path { stroke-width: 11; }
.hud.has-touch .hud-speed { inset: 20px 0 auto; font-size: 32px; }
.hud.has-touch .hud-speed span + span { font-size: 9px; }
.hud.has-touch .hud-power { display: none; }
.hud.has-touch .hud-gear { font-size: 13px; text-align: right; }
.hud.has-touch .hud-row { font-size: 12px; gap: 4px; }

@container hud (max-height: 560px) or (max-width: 700px) {
  .hud-order { display: none; }
  .hud-pos-n { font-size: 30px; }
  .hud-lap { font-size: 16px; }
  .hud-clock { min-width: 92px; padding: 2px 8px 3px; }
  .hud-clock-v { font-size: 24px; }
  .hud-times { min-width: 122px; padding: 3px 8px; }
  .hud-time { font-size: 15px; }
  .hud-time.is-now { font-size: 20px; }
  .hud-duel { width: auto; min-width: 122px; padding: 3px 8px; gap: 0 6px; }
  .hud-duel-name { display: none; }
  .hud-duel-row { font-size: 12px; }
  .hud-duel-row b { font-size: 14px; }
  .hud-duel-trend { min-width: 48px; }
  .hud-alert { font-size: 15px; }
  .hud-ticker { max-width: min(380px, 60cqw); font-size: 12px; }
}
@container hud (max-height: 560px) {
  .hud-calls { top: 100px; gap: 5px; }
  .hud:not(.has-touch) .hud-gauge { width: 156px; }
  .hud:not(.has-touch) .hud-dial { height: 76px; }
  .hud:not(.has-touch) .hud-speed { inset: 20px 0 auto; font-size: 32px; }
  .hud:not(.has-touch) .hud-power { display: none; }
  .hud:not(.has-touch) .hud-gear { font-size: 13px; text-align: right; }
  .hud:not(.has-touch) .hud-row { font-size: 12px; gap: 4px; }
  .hud-marshal, .hud-cam, .hud-pause { min-width: 50px; }
  .hud-steer { width: clamp(140px, 22cqw, 200px); height: 132px; }
  .hud-drive { width: clamp(140px, 22cqw, 190px); height: 140px; }
  .hud-marshal { left: calc(var(--edge-l) + clamp(140px, 22cqw, 200px) + 8px); }
  .hud-cam, .hud-pause { right: calc(var(--edge-r) + clamp(140px, 22cqw, 190px) + 8px); }
}
/* Upright phones: the extra keys sit above the pads, the calls below the boards. */
@container hud (orientation: portrait) and (max-width: 700px) {
  /* The corner boards shrink so that the clock fits between them. */
  .hud-pos { gap: 6px; padding: 3px 6px; }
  .hud-pos .hud-label { display: none; }
  /* Hung below its box: beside the lap it would run under the clock. */
  .hud-pos { position: relative; }
  .hud-penalty { position: absolute; top: 100%; left: -3px; margin-top: 3px; padding: 1px 6px; background: var(--ink); white-space: nowrap; }
  .hud-pos-n { font-size: 24px; }
  .hud-pos-n small { font-size: 13px; }
  .hud-times { min-width: 116px; }
  .hud.has-touch .hud-map { --tall: 92px; width: min(128px, var(--tall) * var(--ratio)); }
  .hud-ticker { position: absolute; top: 222px; left: 50%; transform: translateX(-50%); width: max-content; max-width: 92cqw; }
  .hud-calls { top: max(280px, 32cqh); }
  .hud-marshal { left: var(--edge-l); bottom: calc(var(--edge-b) + clamp(120px, 24cqh, 160px) + 8px); }
  .hud-cam { right: var(--edge-r); bottom: calc(var(--edge-b) + clamp(120px, 28cqh, 170px) + 8px); }
  .hud-pause { right: calc(var(--edge-r) + 66px); bottom: calc(var(--edge-b) + clamp(120px, 28cqh, 170px) + 8px); }
  .hud-steer { width: calc(50cqw - 16px); }
  .hud-drive { width: calc(50cqw - 16px); }
}
/* On a rally stage the notes hang below the clock, and everything else that is called out goes below them. */
.hud.is-rally .hud-ticker { margin-top: 132px; }
.hud.is-rally .hud-calls { top: 250px; }
@container hud (max-height: 480px) { .hud.is-rally .hud-ticker { margin-top: 82px; } .hud.is-rally .hud-calls { top: 178px; } }
`;
