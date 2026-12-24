// Drives the dev server in Chrome and saves screenshots to screenshots/.
// node scripts/shots.mjs <name> [--url http://localhost:5199] [--size 1600x900] [--do "<js run in the page>"]
//   [--keys "KeyW:2,KeyW+KeyA:0.6"] [--every 0.5] [--wait 1]
// The page offers window.tenths = { ctx, stage }.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const opt = (n, d) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : d);
const name = args[0] ?? 'shot';
const [width, height] = opt('size', '1600x900').split('x').map(Number);
mkdirSync('screenshots', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width, height } });
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(`[${m.type()}]`, m.text()));
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(opt('url', 'http://localhost:5199'));
await page.waitForTimeout(800);
const code = opt('do', '');
if (code) {
  const r = await page.evaluate(code);
  if (r !== undefined) console.log('result', JSON.stringify(r));
}
await page.waitForTimeout(Number(opt('wait', '1')) * 1000);
let i = 0;
const snap = async () => page.screenshot({ path: `screenshots/${name}-${i++}.png` });
await snap();
const every = Number(opt('every', '0'));
for (const part of opt('keys', '').split(',').filter(Boolean)) {
  const [keys, sec] = part.split(':');
  const list = keys === '-' ? [] : keys.split('+');
  for (const k of list) await page.keyboard.down(k);
  let left = Number(sec);
  while (left > 0) {
    const t = every > 0 ? Math.min(every, left) : left;
    await page.waitForTimeout(t * 1000);
    left -= t;
    if (every > 0) await snap();
  }
  for (const k of list) await page.keyboard.up(k);
  if (every === 0) await snap();
}
const end = opt('end', '');
if (end) console.log('end', JSON.stringify(await page.evaluate(end)));
await browser.close();
