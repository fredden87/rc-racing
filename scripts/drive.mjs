/* global window, document, KeyboardEvent */
// Drives whole laps in the dev server with the keyboard, as a fair club driver would, and saves a strip of screenshots.
// node scripts/drive.mjs <name> [--url http://localhost:5199] [--track foxhole] [--power nitro] [--field easy] [--time noon] [--weather dry] [--format main] [--camera chase]
//   [--mode quick|trial|practice] [--car skitter] [--pace 5.5] [--seconds 30] [--every 3] [--size 1280x720]
// Prints what happened: laps, places, calls for a marshal, contacts and the longest frame of the race.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { gpuArgs, gpuEnv } from './gpu.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : d);
const name = args[0] ?? 'drive';
const [width, height] = opt('size', '1280x720').split('x').map(Number);
mkdirSync('screenshots', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: gpuArgs, env: { ...process.env, ...gpuEnv } });
const page = await browser.newPage({ viewport: { width, height } });
page.on('console', (m) => m.type() === 'error' && console.log('[error]', m.text()));
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(opt('url', 'http://localhost:5199'));
await page.waitForFunction(() => window.tenths);
await page.evaluate(
  async ({ mode, track, power, field, time, weather, format, camera, car, pace }) => {
    const { ctx } = window.tenths;
    const { RaceControlService, CarContact, CarReset, LapCompleted } = await import('/src/features/race/index.ts');
    const { carById, defaultSetup } = await import('/src/features/cars/index.ts');
    const { planEvent, DEFAULT_CHOICES } = await import('/src/features/menu/event.ts');
    ctx.settings.set('camera.mode', camera);
    const control = ctx.services.get(RaceControlService);
    const ride = { carId: car, power, setup: defaultSetup(carById(car)), look: { livery: carById(car).liveries[0].id, custom: null, number: 7 } };
    const plan = planEvent(mode, { ...DEFAULT_CHOICES, trackId: track, difficulty: field, time, weather, format }, ride, { steering: 0.5, stability: 0.5 }, 11);
    control.start(plan.first);
    ctx.nav.go('race');
    const log = (window.driven = { laps: [], marshals: 0, places: [], contacts: 0, longest: 0 });
    const down = new Set();
    const key = (code, on) => {
      if (on === down.has(code)) return;
      window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, bubbles: true }));
      if (on) down.add(code);
      else down.delete(code);
    };
    const me = control.session.player;
    ctx.bus.on(CarReset, (e) => e.index === me.index && log.marshals++);
    // Knocks from other cars and the track's edge; landing on the belly pan does not count.
    ctx.bus.on(CarContact, (e) => e.index === me.index && (e.kind === 'wall' || e.kind === 'car') && e.speed > 0.8 && log.contacts++);
    ctx.bus.on(LapCompleted, (e) => e.index === me.index && log.laps.push(Number(e.time.toFixed(2))));
    const p = { x: 0, y: 0, z: 0, tx: 0, tz: 1, half: 1, curvature: 0, surface: 0 };
    let last = window.performance.now();
    const tick = (now) => {
      const { session } = control;
      // Shaders compile before the start, which nobody drives through.
      if (session?.phase === 'racing') log.longest = Math.max(log.longest, now - last);
      last = now;
      if (!session) return;
      if (session.phase === 'racing') {
        const { center } = session.track;
        const v = me.car.speed;
        const q = me.car.rotation;
        const fx = 2 * (q.x * q.z + q.w * q.y);
        const fz = 1 - 2 * (q.x ** 2 + q.y ** 2);
        center.at((me.s + 0.8 + v * 0.26) % center.length, p);
        const dx = p.x - me.car.position.x;
        const dz = p.z - me.car.position.z;
        const right = Math.atan2(dz * fx - dx * fz, dx * fx + dz * fz) + me.car.angularVelocity.y * 0.08;
        let bend = 0.02;
        for (let d = 0.4; d < 1 + v * 0.5; d += 0.4) bend = Math.max(bend, Math.abs(center.at((me.s + d) % center.length, p).curvature));
        const most = Math.min(14, Math.sqrt(pace / bend));
        key('KeyD', right > 0.05);
        key('KeyA', right < -0.05);
        key('KeyW', v < most);
        key('KeyS', v > most * 1.25);
        if (log.places.at(-1) !== me.place) log.places.push(me.place);
      }
      window.requestAnimationFrame(tick);
    };
    window.requestAnimationFrame(tick);
  },
  {
    mode: opt('mode', 'quick'), track: opt('track', 'foxhole'), power: opt('power', 'electric'), field: opt('field', 'easy'), time: opt('time', 'noon'), weather: opt('weather', 'dry'), format: opt('format', 'main'),
    camera: opt('camera', 'chase'), car: opt('car', 'skitter'), pace: Number(opt('pace', '5.5')),
  },
);
await page.waitForFunction(() => document.querySelector('.hud-call.is-go'), null, { timeout: 20_000 }).catch(() => undefined);
const every = Number(opt('every', '3'));
const count = Math.round(Number(opt('seconds', '30')) / every);
for (let i = 0; i < count; i++) {
  await page.waitForTimeout(every * 1000);
  await page.screenshot({ path: `screenshots/${name}-${i}.png` });
}
console.log(name, JSON.stringify(await page.evaluate(() => window.driven)));
await browser.close();
