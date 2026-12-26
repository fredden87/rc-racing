/** A race-day timing board crossed with a hobby shop decal sheet: ink panels, thin rules, one orange. */
export const MENU_CSS = `
/* Front page */
.menu-side { position: absolute; top: 0; bottom: 0; left: 0; width: clamp(380px, 34cqw, 440px); overflow-y: auto; overscroll-behavior: contain;
  display: flex; flex-direction: column; gap: 14px; background: var(--panel); border-right: 3px solid var(--signal);
  padding: max(20px, env(safe-area-inset-top)) 22px max(16px, env(safe-area-inset-bottom)) max(22px, env(safe-area-inset-left)); }
.wordmark h1 { margin: 0; font-size: clamp(52px, 7.4cqw, 96px); font-weight: 900; font-style: italic; line-height: 0.86; letter-spacing: -0.015em; text-transform: uppercase; }
.wordmark h1::after { content: ''; display: block; width: 90%; height: 9px; margin-top: 8px;
  background: linear-gradient(90deg, var(--signal) 0 46%, transparent 46% 49%, var(--paper) 49% 61%, transparent 61% 64%, var(--paper) 64% 69%, transparent 69% 72%, var(--paper) 72% 74%, transparent 74%);
  transform: skewX(-18deg); }
.wordmark p { margin: 8px 0 0; font-size: 12px; letter-spacing: 0.07em; text-transform: uppercase; color: var(--muted); }
.wordmark { position: relative; }
.wordmark-settings { position: absolute; right: 0; bottom: -6px; }
.wordmark p b { color: var(--paper); margin-right: 4px; }
.ride { display: grid; grid-template-columns: auto 1fr auto; gap: 4px 12px; align-items: center; padding: 10px 0; border-block: 1px solid var(--line); text-transform: uppercase; }
.ride-number { grid-row: span 2; min-width: 56px; padding: 0 8px; text-align: center; font-size: 36px; font-weight: 900; font-style: italic; background: var(--paper); color: var(--ink); border-radius: 2px; }
.ride-name { grid-column: 2 / span 2; display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.ride-name b { font-size: 24px; }
.ride-name small { color: var(--muted); letter-spacing: 0.08em; }
.ride .tag { justify-self: start; }
.ride-credits { justify-self: end; }
.ride-credits b { font-size: 22px; font-variant-numeric: tabular-nums; }
.ride-credits small { margin-left: 5px; color: var(--muted); }
.menu-list { display: flex; flex-direction: column; }
.btn.menu-entry { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; width: 100%; min-height: 46px; padding: 6px 10px;
  background: transparent; border: 0; border-bottom: 1px solid var(--line); border-radius: 0; text-align: left; }
/* Below the ways to race: the rest two abreast, so that the whole list fits a small window. */
.menu-group { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 8px; margin-top: 12px; }
.menu-group-name { grid-column: 1 / -1; padding: 0 10px 3px; font-size: 11px; font-weight: 700; letter-spacing: 0.2em; text-transform: uppercase; color: var(--muted); border-bottom: 1px solid var(--line); }
.menu-group .btn.menu-entry { flex-direction: column; align-items: flex-start; justify-content: center; gap: 1px; min-height: 48px; padding: 4px 0 4px 10px; }
.menu-group .menu-entry-name { font-size: clamp(18px, 1.6cqw, 20px); line-height: 1.05; }
.menu-group .menu-entry-note { text-align: left; font-size: 11.5px; letter-spacing: 0.03em; line-height: 1.15; }
.btn.menu-entry:hover, .btn.menu-entry:focus-visible { background: var(--signal); color: var(--ink); }
.menu-entry-name { font-size: 26px; font-weight: 800; white-space: nowrap; }
.menu-entry-note { font-size: 12px; font-weight: 600; letter-spacing: 0.06em; color: var(--muted); text-align: right; }
.menu-entry:hover .menu-entry-note, .menu-entry:focus-visible .menu-entry-note { color: var(--ink); }

/* Full pages */
.page { position: absolute; inset: 0; display: flex; flex-direction: column; background: rgb(20 24 27 / 0.95);
  padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left); }
.page-results { background: rgb(20 24 27 / 0.9); }
.page-head, .page-foot { display: flex; align-items: center; gap: 14px; padding: 10px clamp(12px, 3cqw, 36px); flex: none; }
.page-results .page-head h2 { flex: 0 1 auto; }
.page-results .foot-note { flex: 1 0 auto; min-width: 0; }
.page-head { border-bottom: 1px solid var(--line); }
.page-head h2 { margin: 0; flex: 1; font-size: clamp(22px, 3.4cqw, 34px); font-weight: 900; font-style: italic; text-transform: uppercase; line-height: 1.1; }
.page-foot { border-top: 1px solid var(--line); flex-wrap: wrap; justify-content: flex-end; }
.foot-note { flex: 1; min-width: 140px; color: var(--muted); font-size: 14px; }
.foot-note.is-end { flex: 0 1 auto; min-width: 0; text-align: right; }
.page-body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 16px clamp(12px, 3cqw, 36px); }
.rules { margin: 0; padding-left: 18px; }
.rules li { margin: 0 0 6px; line-height: 1.35; }
.page h3 { margin: 18px 0 8px; font-size: 15px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; color: var(--signal); }
.tag { padding: 2px 8px; font-size: 12px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; border-radius: 2px; white-space: nowrap; }
.tag-electric { background: var(--paper); color: var(--ink); }
.tag-nitro { background: var(--signal); color: var(--ink); }

/* Controls */
.field { padding: 9px 0; border-bottom: 1px solid var(--line); }
.field-label { margin-bottom: 6px; font-size: 12px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; color: var(--muted); }
.field-note { margin: 6px 0 0; font-size: 13px; color: var(--muted); }
.headline + .field-note { margin-bottom: 14px; }
.stack { display: flex; flex-direction: column; gap: 4px; }
.seg { display: flex; flex-wrap: wrap; gap: 4px; }
.seg .btn { flex: 1 1 auto; min-width: 46px; font-size: 15px; }
.slider { display: flex; align-items: center; gap: 14px; }
.slider input { flex: 1; min-width: 0; height: 36px; accent-color: var(--signal); }
.slider output { min-width: 48px; text-align: right; font-size: 18px; font-weight: 800; font-variant-numeric: tabular-nums; }
.actions, .confirm { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 12px; }

/* Setup */
.setup-body { display: grid; grid-template-columns: minmax(200px, 0.8fr) minmax(280px, 1.4fr) minmax(280px, 1.1fr); gap: 0 28px; align-content: start; }
.track-list { display: flex; flex-direction: column; gap: 4px; align-self: start; }
.btn.track-item { flex: none; display: flex; flex-direction: column; align-items: flex-start; text-align: left; border-left-width: 4px; }
.track-item b { font-size: 19px; }
.track-item small { font-size: 12px; text-transform: none; letter-spacing: 0; opacity: 0.75; }
.setup-preview { align-self: start; }
.plan { margin: 0; background: var(--ink-2); border: 1px solid var(--line); }
.plan svg { display: block; width: 100%; height: clamp(180px, 36cqh, 380px); }
.plan .verge, .plan .road { fill: none; stroke-linejoin: round; }
.plan .verge { stroke: var(--paper); }
.plan .road { stroke: #46525a; }
.plan .jump { fill: #7c8886; }
.plan .pit { fill: none; stroke: var(--muted); stroke-width: 0.4; stroke-dasharray: 0.8 0.6; }
.plan .line { stroke: var(--paper); stroke-width: 0.45; }
.plan .arrow { fill: var(--signal); }
.plan .stand { fill: var(--paper); }
.plan .sign { font-size: 1.2px; font-weight: 800; letter-spacing: 0.08em; text-anchor: middle; fill: var(--ink); }
.plan .zone { fill: none; stroke: var(--signal); stroke-width: 0.45px; }
.plan .gate { fill: var(--signal); }
.plan .sign.is-gate { font-size: 0.85px; letter-spacing: 0; }
.plan .sign.is-mark { font-size: 1.3px; letter-spacing: 0; }
.plan .sign.is-pit { fill: var(--muted); }
.blurb { margin: 10px 0; }
.facts { display: grid; grid-template-columns: auto 1fr; gap: 2px 16px; margin: 0; font-variant-numeric: tabular-nums; }
.facts dt { font-size: 12px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted); }
.facts dd { margin: 0; font-weight: 700; }

/* Club night */
.club-body { display: grid; grid-template-columns: minmax(280px, 1.1fr) minmax(300px, 1fr); gap: 0 36px; align-content: start; }
.club-date { margin: 0 0 2px; color: var(--signal); font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; }
.club-body .field { margin-top: 12px; border-top: 1px solid var(--line); }
.club-best { display: flex; align-items: center; gap: 14px; min-height: 48px; padding: 10px 0; }
.club-best p { margin: 0; }
.club-best b, .club-best small { display: block; }
.club-coming { grid-column: 1 / -1; margin-top: 8px; }
.club-best small { color: var(--muted); font-size: 13px; }

/* Sponsors */
.nameplate { display: inline-block; flex: none; padding: 4px 10px 3px; border-bottom: 3px solid; font-weight: 800; line-height: 1.15; letter-spacing: 0.03em; text-transform: uppercase; white-space: nowrap; }
.sponsor-move { display: flex; align-items: center; gap: 12px; margin: 2px 0 10px; font-size: 15px; }
.sponsor-move .nameplate { font-size: 13px; }
.sponsor-move.is-up span:last-child { color: var(--good); }
.deal { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px 28px; align-items: start; padding: 4px 0 18px; border-bottom: 1px solid var(--line); }
.deal .nameplate { font-size: 24px; }
.deal .headline { margin: 10px 0 4px; }
.deal .blurb { margin: 4px 0 0; }
.deal-count { display: flex; gap: 6px; margin-top: 12px; }
.deal-count i { width: 34px; height: 10px; border: 1px solid var(--muted); }
.deal-count i.is-good { background: var(--good); border-color: var(--good); }
.deal-count i.is-missed { background: var(--muted); }
.firms { list-style: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 0 32px; margin: 0; padding: 0; }
.firms li { display: flex; flex-direction: column; align-items: flex-start; min-width: 0; padding: 14px 0; border-bottom: 1px solid var(--line); }
.firms .nameplate { font-size: 17px; }
.firms .blurb { margin: 8px 0; color: var(--muted); }
.firms .facts { margin-bottom: 12px; }
.firms .btn { margin-top: auto; }

/* Championship */
.series-list { max-width: 1320px; }
.series { display: grid; grid-template-columns: minmax(300px, 1fr) minmax(0, 660px); gap: 8px 28px; align-items: start; padding: 16px 0 18px; border-bottom: 1px solid var(--line); }
.series-rounds { list-style: none; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; margin: 4px 0 0; padding: 0; }
.series-rounds li { min-width: 0; }
.series-rounds b, .series-rounds span { display: block; font-size: 13px; line-height: 1.25; }
.series-rounds b { margin-top: 5px; }
.series-rounds span { color: var(--muted); }
/* Small plans show the shape of the lap and leave the rest out. */
.series-rounds .plan svg, .rounds .plan svg { height: 84px; padding: 5px; box-sizing: border-box; }
:is(.series-rounds, .rounds) .plan :is(.pit, .arrow) { display: none; }
.series h3 { margin: 0 0 4px; font-size: 22px; color: var(--paper); }
.series p { margin: 2px 0; }
.series .btn { margin-top: 10px; }
.series-title { font-size: 20px !important; }
.series-best { display: flex; align-items: center; gap: 10px; font-weight: 700; }
.trophy { flex: none; }
.finale { display: flex; align-items: center; gap: 24px; margin-bottom: 22px; padding-bottom: 20px; border-bottom: 2px solid var(--signal); }
.finale-series { margin: 0; color: var(--signal); font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; }
.finale .headline { margin: 0; }
.series-facts { color: var(--muted); font-size: 14px; }
.columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 8px 32px; align-items: start; }
.rounds { list-style: none; margin: 0; padding: 0; }
.rounds li { display: grid; grid-template-columns: 112px 1fr; column-gap: 14px; align-content: center; padding: 8px 0; border-bottom: 1px solid var(--line); }
.rounds .plan { grid-row: span 2; }
.rounds li b { align-self: end; }
.rounds li.is-next .plan { border-color: var(--signal); }
.rounds li span { font-size: 13px; color: var(--muted); }
.rounds .btn-swap { grid-column: 2; justify-self: start; margin-top: 8px; }
.setup-preview .btn-swap { margin-top: 12px; }
/* A series of one's own */
.calendar .rounds { margin-top: 6px; }
.calendar .rounds li { align-content: start; padding: 10px 0; }
.calendar-head { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; }
.rounds .calendar-head b { align-self: center; }
.calendar-day { display: flex; flex-wrap: wrap; gap: 6px 14px; margin-top: 4px; }
.calendar .rounds .btn { font-size: 13px; padding-inline: 10px; }
.calendar-move { display: flex; gap: 4px; margin-left: auto; }
.rounds li.is-done { opacity: 0.5; }
.rounds li.is-next { color: var(--signal); }

/* Records */
.records { display: grid; grid-template-columns: minmax(0, 1fr) minmax(200px, 280px); gap: 0 40px; align-content: start; }
.record-row { display: grid; grid-template-columns: minmax(130px, 0.7fr) repeat(2, minmax(0, 1fr)); gap: 6px; align-items: center; padding: 6px 0; border-bottom: 1px solid var(--line); }
.record-track b, .cup b { display: block; font-size: 19px; font-weight: 800; line-height: 1.15; }
.record-track small, .cup small { color: var(--muted); font-size: 13px; }
.btn.record { display: grid; grid-template-columns: 1fr auto; gap: 0 10px; align-items: center; width: 100%; padding: 6px 12px; text-align: left; border-left-width: 4px; }
.record-power { grid-column: 1 / -1; font-size: 11px; letter-spacing: 0.12em; opacity: 0.75; }
.record b { white-space: nowrap; font-size: 24px; font-variant-numeric: tabular-nums; line-height: 1.1; }
.record small { font-size: 12px; text-transform: none; letter-spacing: 0; opacity: 0.8; }
.record-goal { text-align: right; font-variant-numeric: tabular-nums; }
.record.is-complete { border-left-color: var(--good); }
.pips { display: flex; gap: 4px; justify-content: flex-end; }
.pips i { width: 18px; height: 8px; border: 1px solid currentColor; transform: skewX(-18deg); }
.pips .is-on { background: currentColor; }
.badges, .log-book { grid-column: 1 / -1; margin-top: 18px; }
.log-book .sheet { max-width: 780px; }
.log-book .is-sum td { border-bottom: 0; border-top: 2px solid var(--paper); }
.badge-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 6px; }
.btn.badge { display: flex; align-items: center; gap: 12px; padding: 7px 10px; text-align: left; text-transform: none; letter-spacing: 0; }
.badge b { display: block; font-size: 17px; font-weight: 800; line-height: 1.15; }
.badge small { display: block; font-size: 12px; line-height: 1.25; opacity: 0.8; }
.badge-pin { flex: none; display: grid; place-items: center; width: 42px; height: 42px; box-sizing: border-box; border: 2px dashed var(--line); border-radius: 50%; color: var(--muted); font-size: 15px; font-weight: 800; }
.badge.is-won .badge-pin { border: 3px solid #d9a531; background: var(--signal); color: var(--ink); box-shadow: inset 0 0 0 1px var(--ink); }
.cup { display: flex; align-items: center; gap: 14px; padding: 8px 0; border-bottom: 1px solid var(--line); }
.cup-shelf { flex: none; width: 40px; height: 44px; }
.cup-shelf:empty { border: 1px dashed var(--line); border-radius: 2px; }

/* Tables */
.ranking-move { display: flex; align-items: baseline; gap: 10px; margin: 2px 0 10px; font-size: 15px; }
.ranking-move span:first-child { font-size: 12px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted); }
.ranking-move b { font-size: 22px; font-weight: 800; line-height: 1; }
.ranking-move.is-up b { color: var(--good); }
.ranking-move.is-down b { color: var(--signal); }
.sheet { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.sheet th { padding: 4px 8px; font-size: 11px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted); text-align: right; border-bottom: 2px solid var(--paper); white-space: nowrap; }
.sheet td { padding: 6px 8px; text-align: right; border-bottom: 1px solid var(--line); font-weight: 700; white-space: nowrap; }
.sheet .grow { width: 100%; text-align: left; }
.lap-board { margin-bottom: 14px; }
.lap-board .grow { white-space: normal; }
.lap-board caption { padding-bottom: 4px; border-bottom: 2px solid var(--paper); font-size: 12px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; text-align: left; color: var(--muted); }
.ranking td.grow { white-space: normal; overflow-wrap: anywhere; }
/* Under the name: beside it the points would not fit. */
.sheet.ranking td small { display: block; margin: 1px 0 0; white-space: normal; }
.team-sheet { margin-bottom: 18px; }
.team-sheet .team { text-align: left; }
.team-sheet td.grow { white-space: normal; }
.sheet td small { margin-left: 6px; font-size: 11px; color: var(--muted); }
.sheet tr.is-me td { background: var(--signal); color: var(--ink); }
.sheet tr.is-guest td { background: var(--paper); color: var(--ink); }
.sheet tr:is(.is-me, .is-guest) td small { color: var(--ink); }
.sheet td.is-fastest { color: var(--good); }
.sheet tr:is(.is-me, .is-guest) td.is-fastest { color: var(--ink); text-decoration: underline; }
.story { margin: -2px 0 12px; font-size: 18px; font-weight: 700; }
.headline { margin: 0 0 10px; font-size: clamp(30px, 5cqw, 52px); font-weight: 900; font-style: italic; text-transform: uppercase; line-height: 1; }
.advice { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin: 0 0 18px; font-size: 16px; }
.laps { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(86px, 1fr)); gap: 4px; }
.laps li { padding: 3px 8px 4px; background: var(--ink-2); border-left: 3px solid var(--line); }
.laps small { display: block; font-size: 11px; color: var(--muted); }
.laps b { font-size: 17px; font-variant-numeric: tabular-nums; }
.laps .is-best { border-color: var(--good); }
.laps .is-best b { color: var(--good); }
.laps .is-slow { border-color: var(--signal); }
.lap-chart { display: grid; grid-template-columns: auto 1fr; gap: 0 10px; }
.lap-chart ol { list-style: none; margin: 0; padding: 0; }
.lap-chart li { height: 24px; line-height: 24px; font-size: 14px; white-space: nowrap; }
.lap-chart li.is-me { color: var(--signal); font-weight: 800; }
.lap-chart li i { display: inline-block; width: 8px; height: 12px; margin-right: 6px; vertical-align: -1px; }
.lap-chart svg { width: 100%; background: var(--ink-2); overflow: visible; }
.lap-chart polyline { fill: none; stroke-width: 3; stroke-linejoin: round; }
.lap-chart .is-me { stroke-width: 6; }
.lap-chart .grid { stroke: var(--line); stroke-width: 1; }
.lap-chart .stop { stroke: var(--paper); stroke-width: 9; stroke-linecap: round; }
.lap-chart .laps-axis { grid-column: 2; display: flex; justify-content: space-between; font-size: 11px; color: var(--muted); }
.pay ul { list-style: none; margin: 0; padding: 0; }
.pay li { display: flex; justify-content: space-between; gap: 12px; padding: 4px 0; border-bottom: 1px solid var(--line); font-variant-numeric: tabular-nums; }
.pay .pay-total { border-bottom: 2px solid var(--paper); font-size: 19px; font-weight: 800; }
.pay .pay-total b { color: var(--signal); }
.goal { position: relative; margin-top: 8px; padding-bottom: 8px; font-size: 14px; color: var(--muted); }
.goal::after { content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: var(--line); }
.goal i { position: absolute; left: 0; bottom: 0; height: 3px; z-index: 1; background: var(--signal); }

/* Settings */
.settings-body { flex: 1; min-height: 0; display: flex; }
.tabs { flex: none; width: 180px; display: flex; flex-direction: column; gap: 4px; padding: 16px 8px 16px clamp(12px, 3cqw, 36px); overflow-y: auto; }
.tabs .btn { text-align: left; }
.settings-pane > * { max-width: 620px; }
.keys { display: flex; flex-direction: column; }
.words { width: 100%; max-width: 320px; height: 42px; padding: 0 12px; font: inherit; font-size: 19px; font-weight: 800; background: var(--paper); color: var(--ink); border: 0; border-radius: 2px; }
.words::placeholder { color: var(--ink); opacity: 0.55; }
.key-row { display: grid; grid-template-columns: 1fr auto 130px; gap: 10px; align-items: center; padding: 4px 0; border-bottom: 1px solid var(--line); }
.key-caps { display: flex; gap: 4px; flex-wrap: wrap; justify-content: flex-end; }
kbd { min-width: 30px; padding: 2px 7px; text-align: center; font: 700 14px var(--font); border: 1px solid var(--muted); border-bottom-width: 3px; border-radius: 3px; }
.page textarea { width: 100%; padding: 8px; resize: vertical; background: var(--ink-2); color: var(--paper); border: 1px solid var(--line); border-radius: 2px; font: 12px/1.4 ui-monospace, Menlo, monospace; user-select: text; -webkit-user-select: text; }
.data-message { min-height: 1.35em; margin: 0; font-weight: 700; color: var(--good); }
.warning { padding: 8px 12px; border-left: 4px solid var(--signal); background: var(--ink-2); }

/* Pause */
.btn.race-skip { position: absolute; left: 50%; bottom: max(18px, env(safe-area-inset-bottom)); transform: translateX(-50%); }
.pause { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; overflow-y: auto; background: rgb(20 24 27 / 0.55); }
.pause-box { display: flex; flex-direction: column; gap: 6px; width: min(320px, 90cqw); max-height: 100%; overflow-y: auto; margin: auto; padding: 18px 20px; background: var(--ink); border-top: 4px solid var(--signal); border-radius: 2px; }
.pause-box h2 { margin: 0; font-size: 34px; font-weight: 900; font-style: italic; text-transform: uppercase; line-height: 1; }
.pause-box .field-note { margin: 0 0 6px; }

/* Narrower than three columns */
/* The choice of track and its plan stay in sight while the options scroll, where there is height for them. */
@container ui (min-width: 1021px) and (min-height: 620px) {
  .track-list, .setup-preview { position: sticky; top: 0; max-height: calc(100cqh - 154px); overflow-y: auto; }
}
@container ui (min-width: 1021px) and (max-height: 700px) {
  .setup-preview .plan svg { height: 28cqh; }
}
@container ui (max-width: 1020px) {
  .setup-body { grid-template-columns: minmax(170px, 0.7fr) 1.3fr; }
  .setup-options { grid-column: 1 / -1; }
  .record-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .record-track { grid-column: 1 / -1; }
  .btn.record { grid-template-columns: 1fr; padding-inline: 8px; }
  .record .pips { justify-content: flex-start; margin: 3px 0; }
  .record-goal { text-align: left; }
}
/* Upright phones */
@container ui (max-width: 700px) {
  .menu-side { top: auto; right: 0; width: 100%; max-height: 92%; border-right: 0; border-top: 3px solid var(--signal); padding-top: 14px; gap: 10px; }
  .wordmark h1 { font-size: 54px; }
  .menu-group .menu-entry-note { display: none; }
  .menu-group .btn.menu-entry { min-height: 44px; }
  .tag { white-space: normal; letter-spacing: 0.06em; text-align: center; }
  .setup-body, .club-body, .deal { display: block; }
  .deal .btn { margin-top: 12px; }
  .sponsor-move { flex-wrap: wrap; gap: 6px 12px; }
  .club-plan { margin-bottom: 14px; }
  .track-list { flex-direction: row; overflow-x: auto; padding-bottom: 6px; }
  .btn.track-item { flex: 0 0 170px; }
  .setup-preview { margin-top: 10px; }
  .plan svg { height: 220px; }
  .records { display: block; }
  .series { display: block; }
  .series-rounds { margin-top: 14px; gap: 10px 6px; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); }
  .series-rounds .plan svg { height: 58px; padding: 3px; }
  .settings-body { flex-direction: column; }
  .tabs { flex-direction: row; width: auto; overflow-x: auto; padding: 8px 12px; border-bottom: 1px solid var(--line); }
  .tabs .btn { flex: none; }
  .key-row { grid-template-columns: 1fr auto 104px; }
  .sheet .optional { display: none; }
  .sheet th, .sheet td { padding-inline: 4px; font-size: 13px; }
  .sheet th { font-size: 10px; letter-spacing: 0.04em; }
  .page-foot .btn { flex: 1 1 auto; }
  .foot-note { flex-basis: 100%; }
}
/* Windows with room to spare */
@container ui (min-height: 880px) and (min-width: 701px) {
  .menu-side { gap: 18px; padding-top: 28px; }
  .btn.menu-entry { min-height: 52px; }
  .menu-group { margin-top: 16px; }
  .menu-group .btn.menu-entry { min-height: 52px; }
}
/* A laptop's window: all the entries without scrolling */
@container ui (max-height: 840px) and (min-width: 701px) {
  .wordmark h1 { font-size: 70px; }
  .btn.menu-entry { min-height: 39px; padding-block: 2px; }
  .menu-group { margin-top: 9px; }
  .menu-group .btn.menu-entry { min-height: 40px; padding-block: 1px; }
}
/* Low windows */
@container ui (max-height: 712px) {
  /* The name beside the car, and the entries two abreast, so that all of them are on the screen. */
  .menu-side { display: grid; grid-template-columns: auto 1fr auto; align-items: center; align-content: start; column-gap: 12px; }
  .wordmark { display: contents; }
  .wordmark-settings { position: static; order: 2; padding-inline: 8px; }
  .menu-list { order: 3; }
  .ride-name small, .ride-credits small { display: none; }
  .menu-list { grid-column: 1 / -1; }
  .menu-side .wordmark h1 { font-size: 34px; }
  .wordmark p { display: none; }
  .menu-side { top: 0; right: auto; width: 456px; max-height: none; border-top: 0; border-right: 3px solid var(--signal); }
  .menu-list .btn.menu-entry { min-height: 40px; padding-block: 1px; }
  .menu-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 8px; }
  .menu-entry-note { display: none; }
  .menu-entry-name { font-size: 20px; }
  .ride-number { font-size: 26px; min-width: 42px; }
  .menu-group { display: contents; }
  .menu-group-name { display: none; }
  .menu-group .btn.menu-entry { min-height: 40px; padding-block: 1px; }
}
/* Phones on their side */
@container ui (max-height: 500px) {
  .menu-side { gap: 8px; padding-top: 10px; width: 470px; }
  .menu-list { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .menu-list .btn.menu-entry, .menu-group .btn.menu-entry { flex-direction: row; align-items: center; justify-content: flex-start; min-height: 44px; margin: 0; padding: 1px 0 1px 8px; }
  .wordmark h1 { font-size: 46px; }
  .wordmark h1::after { height: 5px; margin-top: 4px; }
  .wordmark p { margin-top: 3px; }
  .ride { padding: 5px 0; }
  .ride-number { font-size: 26px; min-width: 42px; }
  .ride-name b { font-size: 19px; }
  .menu-list .menu-entry-name { font-size: 16.5px; letter-spacing: 0.01em; line-height: 1; }
  .menu-entry-note { display: none; }
  .page-head, .page-foot { padding-block: 5px; }
  .page-body { padding-block: 8px; }
  .plan svg { height: 170px; }
}
`;
