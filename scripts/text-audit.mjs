/* global window, document, NodeFilter, getComputedStyle */
// Looks for text that is cut off or printed over other text, and for a main menu that has to scroll, on every screen of the dev server and in several window sizes.
// Set in plain Arial, the widest face a player may get.
// node scripts/text-audit.mjs [--url http://localhost:5199] [--shots]
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { gpuArgs, gpuEnv } from './gpu.mjs';

const args = process.argv.slice(2);
const url = args.includes('--url') ? args[args.indexOf('--url') + 1] : 'http://localhost:5199';
const shots = args.includes('--shots');
/** Pages side by side: windows with a mouse and phones, menus and races. Each is resized through its sizes. */
const DESKTOP = [[1600, 900], [1280, 720], [1024, 768]];
const PHONE = [[667, 375], [390, 844]];
/** With text and displays at their largest. */
const LARGE = [[1280, 720], [1920, 1080]];
const MENUS = ['menu', 'setup quick', 'setup trial', 'setup practice', 'setup duty', 'freestyle', 'drag', 'crawl', 'drift', 'drift twin', 'drift friend', 'rally', 'club', 'championship', 'calendar', 'garage', 'records', 'sponsors', 'sponsors deal', 'settings', 'track-builder'];
/** What needs a race before it: the result sheet, and a replay of some free practice. */
const AFTER = ['race teams', 'results', 'replay', 'photo', 'slip', 'crawl-card', 'drift-card', 'battle-card', 'stage'];
const JOBS = [[DESKTOP, MENUS], [DESKTOP, ['race electric', 'race two']], [DESKTOP, AFTER], [PHONE, MENUS], [PHONE, ['race electric']], [PHONE, AFTER], [LARGE, MENUS], [LARGE, ['race electric', 'race two']], [LARGE, ['photo']]];

/** Runs in the page. */
const look = () => {
  const found = [];
  // Every way into the game has to be in sight at once.
  const menu = document.querySelector('.menu-side');
  if (menu && menu.scrollHeight > menu.clientHeight + 1) found.push(`the main menu is ${menu.scrollHeight - menu.clientHeight} px too long`);
  // A page scrolls down only: whatever is wider than it is out of sight.
  for (const page of document.querySelectorAll('.page-body')) if (page.scrollWidth > page.clientWidth + 1) found.push(`the page is ${page.scrollWidth - page.clientWidth} px too wide`);
  const texts = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const text = n.textContent.trim();
    const box = n.parentElement;
    if (!text || !box || !box.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    if (box.closest('svg, script, style, noscript')) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    // What a scrolling or clipping parent leaves of it.
    for (const line of range.getClientRects()) {
      let { left, right, top, bottom } = line;
      const full = right - left;
      let clipped = false;
      for (let p = box; p && p !== document.body; p = p.parentElement) {
        const css = getComputedStyle(p);
        if (css.overflowX === 'visible' && css.overflowY === 'visible') continue;
        const r = p.getBoundingClientRect();
        if (css.overflowX === 'hidden' && right > r.right + 1 && left < r.right) clipped = true;
        left = Math.max(left, r.left);
        right = Math.min(right, r.right);
        top = Math.max(top, r.top);
        bottom = Math.min(bottom, r.bottom);
      }
      if (right - left < 2 || bottom - top < 3 || bottom < 0 || top > window.innerHeight) continue;
      if (clipped || right > window.innerWidth + 1 || left < -1) found.push(`cut off: "${text.slice(0, 50)}" (${Math.round(full)} px wide)`);
      const layer = box.closest('dialog, [role=dialog], .hud, .screen');
      texts.push({ text, left, right, top, bottom, box, layer });
    }
  }
  for (let i = 0; i < texts.length; i++)
    for (let j = i + 1; j < texts.length; j++) {
      const a = texts[i];
      const b = texts[j];
      if (a.box === b.box || a.layer !== b.layer) continue;
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      // Line boxes are taller than the letters in them.
      if (w > 2 && h > Math.min(a.bottom - a.top, b.bottom - b.top) * 0.4) found.push(`overlap: "${a.text.slice(0, 30)}" / "${b.text.slice(0, 30)}"`);
    }
  return [...new Set(found)];
};

mkdirSync('screenshots', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: gpuArgs, env: { ...process.env, ...gpuEnv } });
let count = 0;
await Promise.all(
  JOBS.map(async ([sizes, screens]) => {
    const page = await browser.newPage({ hasTouch: sizes === PHONE });
    page.on('pageerror', (e) => console.log('[pageerror]', e.message));
    await page.goto(url);
    await page.waitForFunction(() => window.tenths);
    await page.evaluate((size) => {
      window.tenths.stage.setQuality('low');
      window.tenths.ctx.settings.set('ui.size', size);
      // As long as a name gets, and in one piece.
      window.tenths.ctx.settings.set('race.driver', 'Thomas-Wilhelmin');
      window.tenths.ctx.settings.set('race.friend', 'Wilhelmina-Womby');
      document.documentElement.style.setProperty('--font', 'Arial, sans-serif');
    }, sizes === LARGE ? 'largest' : 'normal');
    for (const screen of screens) {
      const [name, detail] = screen.split(' ');
      await page.evaluate(
        async ([name, detail]) => {
          const { nav } = window.tenths.ctx;
          const wait = (ms) => new Promise((r) => setTimeout(r, ms));
          // A deal that runs has lines of its own on the setup and result screens.
          if (detail === 'deal' || detail === 'teams') {
            const { SponsorService } = await import('/src/features/sponsors/index.ts');
            window.tenths.ctx.services.get(SponsorService).sign(detail === 'deal' ? 'parrot' : 'kilowatt');
          }
          // Pages of the log book, as long as they get.
          if (name === 'garage' || name === 'records') {
            const { CARS } = await import('/src/features/cars/index.ts');
            const log = { laps: 12345, metres: 1_612_345, mains: 1234, wins: 456, podiums: 789, marshals: 2345 };
            window.tenths.ctx.saves.get('logbook').load(Object.fromEntries(CARS.map((c) => [c.id, log])));
          }
          const press = (t) => [...document.querySelectorAll('button')].find((b) => b.textContent.toUpperCase().startsWith(t))?.click();
          if (name === 'results') {
            // Everybody home after five laps, the player first.
            const { RaceControlService, SessionFinished } = await import('/src/features/race/index.ts');
            const { bus, services } = window.tenths.ctx;
            const { session } = services.get(RaceControlService);
            const lapLog = [28.31, 27.4, 31.877, 27.512, 27.9].map((time) => ({ time, note: 'clean' }));
            const rows = session.results().map((r) => {
              const place = r.isPlayer ? 1 : r.place + 1;
              return { ...r, laps: 5, lapLog, bestLap: 27.4, time: 143 + place * 9.5, penalty: 10, place };
            });
            bus.emit(SessionFinished, { session, results: rows.sort((a, b) => a.place - b.place) });
            await wait(3500);
            nav.go('results');
          } else if (name === 'replay' || name === 'photo') {
            nav.go('setup', { mode: 'practice' });
            await wait(150);
            press('GO PRACTISE');
            // Side by side the pages run slower than the clock on the wall.
            const { ReplayService } = await import('/src/features/replay/index.ts');
            const replay = window.tenths.ctx.services.get(ReplayService);
            for (let i = 0; i < 100 && !(nav.current === 'race' && replay.available); i++) await wait(200);
            nav.go('replay');
            await wait(150);
            if (name === 'photo') press('PHOTO');
          } else if (name === 'slip') {
            nav.go('drag');
            await wait(150);
            press('TO THE START');
            const { RaceControlService } = await import('/src/features/race/index.ts');
            const { session } = window.tenths.ctx.services.get(RaceControlService);
            while (session.phase !== 'finished') session.step(1 / 240);
            for (let i = 0; i < 100 && nav.current !== 'slip'; i++) await wait(200);
          } else if (name === 'crawl-card') {
            nav.go('crawl');
            await wait(150);
            press('TO THE FIRST GATE');
            const { RaceControlService } = await import('/src/features/race/index.ts');
            const { session } = window.tenths.ctx.services.get(RaceControlService);
            while (session.phase !== 'racing') session.step(1 / 240);
            session.requestReset(0);
            while (session.phase !== 'finished') session.step(1 / 240);
            for (let i = 0; i < 100 && nav.current !== 'crawl-card'; i++) await wait(200);
          } else if (name === 'drift-card') {
            nav.go('drift');
            await wait(150);
            press('TO THE START');
            const { RaceControlService } = await import('/src/features/race/index.ts');
            const { session } = window.tenths.ctx.services.get(RaceControlService);
            while (session.phase !== 'finished') session.step(1 / 240);
            for (let i = 0; i < 100 && nav.current !== 'drift-card'; i++) await wait(200);
          } else if (name === 'battle-card') {
            const { RaceControlService } = await import('/src/features/race/index.ts');
            nav.go('drift', { kind: 'twin' });
            // Both runs, for the longest sheet.
            for (const way of ['TO THE START', 'NEXT RUN']) {
              await wait(150);
              press(way);
              const { session } = window.tenths.ctx.services.get(RaceControlService);
              while (session.phase !== 'finished') session.step(1 / 240);
              for (let i = 0; i < 100 && nav.current !== 'battle-card'; i++) await wait(200);
            }
          } else if (name === 'stage') {
            nav.go('rally');
            await wait(150);
            press('TO THE FIRST STAGE');
            const { RaceControlService, SessionFinished } = await import('/src/features/race/index.ts');
            const { bus, services } = window.tenths.ctx;
            const { session } = services.get(RaceControlService);
            bus.emit(SessionFinished, { session, results: session.results().map((r) => ({ ...r, time: 61.3 })) });
            for (let i = 0; i < 100 && nav.current !== 'stage'; i++) await wait(200);
          } else if (name !== 'race') {
            nav.go(name, name === 'setup' ? { mode: detail } : name === 'drift' && detail ? { kind: detail } : undefined);
            // From here on the track is the mirrored one, with its longer name and note.
            if (detail === 'trial') {
              await wait(150);
              press('MIRRORED');
            }
          } else {
            nav.go('setup', { mode: 'quick' });
            await wait(150);
            if (detail === 'two') document.querySelector('[data-key="guest:nitro"]').click();
            else if (detail === 'teams') {
              press('NITRO');
              await wait(100);
              press('TEAMS');
            } else press(detail.toUpperCase());
            await wait(100);
            press('START RACE');
          }
        },
        [name, detail],
      );
      await page.waitForTimeout(name === 'race' ? 5000 : 700);
      // The photographer's panel lies over the replay.
      const shown = await page.evaluate(() => (document.querySelector('.photo-panel') ? 'photo' : window.tenths.ctx.nav.current));
      if (shown !== name) {
        count++;
        console.log(`${screen} did not open, but ${shown}`);
      }
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(350);
        const found = await page.evaluate(look);
        count += found.length;
        for (const f of found) console.log(`${width}x${height}`.padEnd(10), screen.padEnd(15), f);
        if (shots) await page.screenshot({ path: `screenshots/audit-${width}-${screen.replace(' ', '-')}.png` });
      }
    }
    await page.close();
  }),
);
await browser.close();
console.log(count ? `${count} problems` : 'no text is cut off or printed over other text');
process.exitCode = count ? 1 : 0;
