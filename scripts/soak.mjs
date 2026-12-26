/* global window, document, gc */
// Starts one race after another in the dev server, on every track and on drawn layouts, with every car, in every weather, alone and with a second driver, as a knockout or in teams, wins every other one, marshals after every fourth jumps in the yard after every other fourth, and drives a drag pass, a go on the boulders and a drift run after the others, and a stage of a rally after every series.
// node scripts/soak.mjs [--url http://localhost:5199] [--races 20]
// Prints memory after each and fails on an error, a lost car or anything that keeps growing.
import { chromium } from '@playwright/test';
import { gpuArgs, gpuEnv } from './gpu.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : d);
const browser = await chromium.launch({ channel: 'chrome', args: [...gpuArgs, '--js-flags=--expose-gc', '--enable-precise-memory-info'], env: { ...process.env, ...gpuEnv } });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
const problems = [];
page.on('console', (m) => m.type() === 'error' && problems.push(m.text().slice(0, 200)));
page.on('pageerror', (e) => problems.push(e.message));
await page.goto(opt('url', 'http://localhost:5199'));
await page.waitForFunction(() => window.tenths);
const seen = [];
for (let i = 0; i < Number(opt('races', 20)); i++) {
  const now = await page.evaluate(async (i) => {
    const { ctx, stage } = window.tenths;
    const { RaceControlService, SessionFinished } = await import('/src/features/race/index.ts');
    const { CARS, defaultSetup } = await import('/src/features/cars/index.ts');
    const { BOULDERS, MIRRORED, TRACKS, drawLayout, setOwnTracks, survey, trackById, weathersOf } = await import('/src/features/tracks/index.ts');
    const { planEvent, DEFAULT_CHOICES } = await import('/src/features/menu/event.ts');
    const { beginnersHeat } = await import('/src/features/marshal-duty/index.ts');
    const { freestyleRun } = await import('/src/features/freestyle/index.ts');
    const { battleRun, driftRun, DriftNightService, openBattle } = await import('/src/features/drift-night/index.ts');
    const { crawlRun, RockCrawlService } = await import('/src/features/rock-crawl/index.ts');
    const { RALLIES, RallyService } = await import('/src/features/rally/index.ts');
    const { DragNightService } = await import('/src/features/drag-night/index.ts');
    const { PodiumService } = await import('/src/features/podium/index.ts');
    const wait = (ms) => new Promise((r) => window.setTimeout(r, ms));
    const control = ctx.services.get(RaceControlService);
    ctx.settings.set('race.breakages', i % 2 === 1);
    const car = CARS[i % CARS.length];
    const ride = { carId: car.id, power: i % 2 ? 'nitro' : 'electric', setup: defaultSetup(car), look: { livery: car.liveries[0].id, custom: null, number: 7 } };
    // Every fifth race on a layout nobody has seen before.
    const drawn = i % 5 === 3 ? survey(drawLayout(`own-${i}`, 'Drawn', TRACKS[(i * 3) % TRACKS.length].id, i)).def : null;
    setOwnTracks(drawn ? [drawn] : []);
    const trackId = drawn?.id ?? (i % 4 === 2 ? MIRRORED : TRACKS)[i % TRACKS.length].id;
    // All kinds of weather in turn. Where one never comes, take the last that does: in the winter wood that is snow.
    const kinds = weathersOf(trackById(trackId));
    const turn = ['dry', 'shower', 'wet', 'dry', 'drying'][i % 5];
    const weather = kinds.includes(turn) ? turn : kinds.at(-1);
    const choices = { ...DEFAULT_CHOICES, trackId, difficulty: 'hard', guest: i % 3 === 1 ? 'nitro' : 'none', format: i % 3 === 2 ? 'knockout' : i % 6 === 3 ? 'teams' : 'main', weather };
    // Every fourth race ends a series, for the ceremony with the paper cannons.
    const last = i % 4 === 0;
    const race = planEvent('quick', choices, ride, { steering: 0.5, stability: 0.5 }, i).first;
    control.start(last ? { ...race, mode: 'championship' } : race);
    ctx.nav.go('race');
    // Halfway through it rains or snows, or the track is half dry.
    if (race.weather === 'shower' || race.weather === 'drying') while (control.session.time < 60) control.session.step(1 / 240);
    // The first ten only have to fill the caches.
    await wait(i < 10 ? 700 : 2500);
    const lost = control.session.competitors.some((c) => !Number.isFinite(c.car.position.x + c.car.position.y + c.car.position.z));
    let after = 'menu';
    if (i % 2 === 0) {
      // Every other race is won, which leads over the podium to the result sheet.
      const { session } = control;
      const rows = session.results().map((r) => ({ ...r, laps: 5, place: r.isPlayer ? 1 : r.place + 1 }));
      ctx.bus.emit(SessionFinished, { session, results: rows });
      if (last) ctx.services.get(PodiumService).celebrate('Soak Cup', rows.sort((a, b) => a.place - b.place).map((r) => ({ name: r.name, isPlayer: r.isPlayer, points: 9 - r.place })));
      if (last) ctx.nav.go('podium');
      await wait(2800);
      after = ctx.nav.current;
      document.querySelector('[data-key="podium-results"]')?.click();
      await wait(200);
    }
    if (i % 4 === 3) {
      // Home before the others: the cameras show their race, and a button winds it on.
      const { session } = control;
      while (session.phase !== 'racing') session.step(1 / 240);
      for (const c of [session.player, session.guest]) if (c) c.finished = true;
      await wait(2400);
      const button = document.querySelector('[data-key="skip"]');
      button?.click();
      const from = session.time;
      await wait(800);
      if (!button || session.time - from < 2) after = 'no way past the rest of the race';
    }
    if (i % 4 === 3) {
      // Whoever has raced marshals the next heat: a car is off, and the player holds it.
      control.start(beginnersHeat(trackById(trackId), 'noon', weather, i));
      ctx.nav.go('race');
      const { session } = control;
      while (session.time < 5) session.step(1 / 240);
      session.requestReset(0);
      session.lift(0);
      await wait(1200);
      if (!document.querySelector('.duty:not([hidden])') || !session.competitors[0].carried) after = 'no duty';
    }
    if (i % 4 === 1) {
      // A freestyle run in the yard, whose tables, crowd and judges have to go again.
      const { entries } = control.session.config;
      control.start(freestyleRun(entries.filter((e) => e.driver !== 'ai'), 'noon', { steering: 0.5, stability: 0.5 }, i));
      ctx.nav.go('race');
      await wait(1200);
      if (!document.querySelector('.jam:not([hidden])')) after = 'no freestyle';
    }
    if (i % 4 === 2) {
      // A pass down the drag strip, with its tree, its boards and the slip that comes after it.
      const night = ctx.services.get(DragNightService);
      const entry = control.session.config.entries.find((e) => e.driver === 'player');
      night.open(entry, 0, 'dusk', i);
      control.start(night.next(entry, { steering: 0.5, stability: 0.5 }));
      ctx.nav.go('race');
      await wait(1200);
      const { session } = control;
      while (session.phase !== 'finished') session.step(1 / 240);
      await wait(200);
      if (!night.last?.evening) after = 'no drag night';
      // And a go on the boulders, which the clock ends.
      control.start(crawlRun(BOULDERS[(i >> 2) % BOULDERS.length], 'noon', 7, i));
      ctx.nav.go('race');
      await wait(1200);
      const go = control.session;
      while (go.phase !== 'finished') go.step(1 / 240);
      await wait(200);
      if (ctx.services.get(RockCrawlService).last?.session !== go) after = 'no crawl';
      // Three laps before the judges, which the clock ends.
      control.start(i % 8 === 1 ? battleRun(openBattle((i >> 3) % 5, 'night', i, true), 7) : driftRun('night', 7, i));
      ctx.nav.go('race');
      await wait(1200);
      const drift = control.session;
      while (drift.phase !== 'finished') drift.step(1 / 240);
      await wait(200);
      if (i % 8 !== 1 && ctx.services.get(DriftNightService).last?.session !== drift) after = 'no drift night';
    }
    if (i % 4 === 0) {
      // A stage of a rally, with its notes and the runs of the others.
      const rallies = ctx.services.get(RallyService);
      const entry = control.session.config.entries.find((e) => e.driver === 'player');
      rallies.open(RALLIES[(i >> 2) % RALLIES.length], i + 1);
      control.start(rallies.next(entry, { steering: 0.5, stability: 0.5 }));
      ctx.nav.go('race');
      await wait(1500);
      const stage = control.session;
      ctx.bus.emit(SessionFinished, { session: stage, results: stage.results().map((r) => ({ ...r, time: 70 })) });
      if (rallies.last?.session !== stage || rallies.last.rally.driven[0].length !== 6) after = 'no rally';
    }
    ctx.nav.go('menu');
    // The menu drives a race of its own on any of the tracks, and those differ by 25 MB. The garage has none.
    ctx.nav.go('garage');
    await wait(600);
    gc();
    gc();
    const { geometries, textures } = stage.renderer.info.memory;
    return { after, track: choices.trackId, car: car.id, guest: choices.guest, lost, heap: Math.round(performance.memory.usedJSHeapSize / 1e6), geometries, textures, nodes: document.querySelectorAll('*').length };
  }, i);
  if (now.lost) problems.push(`a car left the numbers on ${now.track}`);
  if (now.after !== (i % 2 ? 'menu' : 'podium')) problems.push(`no podium on ${now.track} but ${now.after}`);
  seen.push(now);
  console.log(JSON.stringify(now));
}
await browser.close();
// The first ten see every track and fill the caches; after those the second half against the first.
const settled = seen.slice(10);
const mean = (list, k) => list.reduce((sum, r) => sum + r[k], 0) / list.length;
const half = settled.length >> 1;
if (half >= 4)
  for (const k of ['heap', 'geometries', 'textures', 'nodes'])
    if (mean(settled.slice(half), k) > mean(settled.slice(0, half), k) * 1.06) problems.push(`${k} keeps growing`);
console.log(problems.length ? problems.join('\n') : 'nothing leaks, nothing breaks');
process.exitCode = problems.length ? 1 : 0;
