import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

// The built single file, opened the way a player opens it: straight from disk, without a server.
const file = resolve('dist/index.html');

const open = async (page: Page): Promise<string[]> => {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text());
  });
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) problems.push(`network request: ${r.url()}`);
  });
  await page.goto(pathToFileURL(file).href);
  return problems;
};

const press = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).first().click();
const speed = async (page: Page): Promise<number> => Number.parseInt((await page.locator('.hud-speed').innerText()) || '0', 10);

/** How many different colours a coarse grid over the picture holds: a dead canvas has one. */
const colours = async (page: Page): Promise<number> => {
  const shot = (await page.locator('#view').screenshot()).toString('base64');
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 48;
    canvas.height = 27;
    const g = canvas.getContext('2d');
    if (!g) return 0;
    g.drawImage(image, 0, 0, 48, 27);
    const px = g.getImageData(0, 0, 48, 27).data;
    const seen = new Set<number>();
    for (let i = 0; i < px.length; i += 4) seen.add(((px[i] ?? 0) >> 4) * 256 + ((px[i + 1] ?? 0) >> 4) * 16 + ((px[i + 2] ?? 0) >> 4));
    return seen.size;
  }, shot);
};

test.beforeAll(() => {
  if (!existsSync(file)) throw new Error('dist/index.html is missing: run npm run build first');
});

test('starts a race from disk, renders it and drives', async ({ page }) => {
  const problems = await open(page);
  await press(page, /quick race/i);
  // How hard it will be is the first choice, in sight without scrolling where there is room for three columns.
  const wide = (page.viewportSize()?.width ?? 0) > 1020;
  if (wide) await expect(page.getByRole('button', { name: /^hard$/i })).toBeInViewport({ ratio: 1 });
  await expect(page.getByText(/^quadrel, brackish$/i)).toBeVisible();
  // Without the assists the car is another one: the screen says what to expect.
  await press(page, /^off$/i);
  await expect(page.getByText(/the raw car/i)).toBeVisible();
  // Down there the chosen track is still in sight.
  if (wide) await expect(page.locator('.setup-preview .plan')).toBeInViewport({ ratio: 1 });
  await press(page, /^some$/i);
  await expect(page.getByText(/the raw car/i)).toHaveCount(0);
  await press(page, /^nitro$/i);
  await press(page, /start race/i);
  await expect(page.locator('.hud')).toBeVisible();
  await expect(page.locator('.hud-order')).toContainText('You', { ignoreCase: true });
  // The race clock runs once the tone has gone.
  await expect(page.locator('.hud-clock-v')).toHaveText(/1:5\d/, { timeout: 20_000 });
  await page.keyboard.down('KeyW');
  await expect.poll(() => speed(page), { timeout: 5_000 }).toBeGreaterThan(20);
  await page.keyboard.up('KeyW');
  expect(await colours(page)).toBeGreaterThan(40);
  // Chase, low chase, on board, drivers' stand: from up there an arrow marks the player's car.
  await page.keyboard.press('KeyC');
  await page.keyboard.press('KeyC');
  await page.waitForTimeout(300);
  expect(await colours(page)).toBeGreaterThan(40);
  await expect(page.locator('.hud-marker')).toBeHidden();
  await page.keyboard.press('KeyC');
  await expect(page.locator('.hud-marker')).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  await press(page, /quit to menu/i);
  await expect(page.getByRole('button', { name: /quick race/i })).toBeVisible();
  expect(problems).toEqual([]);
});

test('splits the screen for two drivers, each with their own keys', async ({ page }) => {
  const problems = await open(page);
  await press(page, /quick race/i);
  // With rain on the way, so that its shaders are compiled in every browser too.
  await press(page, /^shower$/i);
  await page.locator('[data-key="guest:electric"]').click();
  await page.locator('[data-key="opponents:0"]').click();
  await press(page, /start race/i);
  const boards = page.locator('.hud');
  await expect(boards).toHaveCount(2);
  await expect(boards.first().locator('.hud-clock-v')).toHaveText(/1:5\d/, { timeout: 20_000 });
  const pace = async (i: number): Promise<number> => Number.parseInt((await boards.nth(i).locator('.hud-speed').innerText()) || '0', 10);
  await page.keyboard.down('ArrowUp');
  await expect.poll(() => pace(1), { timeout: 5_000 }).toBeGreaterThan(20);
  expect(await pace(0)).toBeLessThan(5);
  await page.keyboard.up('ArrowUp');
  expect(await colours(page)).toBeGreaterThan(40);
  await page.keyboard.press('Escape');
  await press(page, /quit to menu/i);
  await expect(boards).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('remembers settings after a reload', async ({ page }) => {
  const problems = await open(page);
  await press(page, /^settings/i);
  await press(page, /low chase/i);
  await page.waitForTimeout(1200);
  await page.reload();
  await press(page, /^settings/i);
  await expect(page.getByRole('button', { name: /low chase/i }).first()).toHaveAttribute('aria-pressed', 'true');
  expect(problems).toEqual([]);
});

test('signs with a sponsor, who is still there after a reload', async ({ page }) => {
  const problems = await open(page);
  await press(page, /^sponsors/i);
  // The last firm of the list is out of reach for a newcomer, but can be read without a mouse.
  const last = page.getByRole('button', { name: /3rd in the club/i });
  await expect(last).toBeDisabled();
  await expect(last).not.toBeInViewport({ ratio: 1 });
  // As often as the window is low.
  await expect(async () => {
    await page.keyboard.press('PageDown');
    await expect(last).toBeInViewport({ ratio: 1, timeout: 300 });
  }).toPass({ timeout: 8_000 });
  await press(page, /^sign, mudlark/i);
  await expect(page.getByRole('button', { name: /^sign, kilowatt/i })).toBeDisabled();
  await page.waitForTimeout(1200);
  await page.reload();
  await press(page, /^sponsors/i);
  await expect(page.locator('.deal')).toContainText('Mudlark', { ignoreCase: true });
  await press(page, /end the deal/i);
  await expect(page.getByRole('button', { name: /^sign, mudlark/i })).toBeEnabled();
  expect(problems).toEqual([]);
});

test('opens every screen without an error', async ({ page }) => {
  const problems = await open(page);
  for (const [name, landmark] of [
    [/^time trial/i, /^garage$/i],
    [/^championship/i, /start series/i],
    [/^free practice/i, /^garage$/i],
    [/^garage/i, /test drive/i],
    [/^settings/i, /graphics/i],
  ] as const) {
    await press(page, name);
    await expect(page.getByRole('button', { name: landmark }).first()).toBeVisible();
    await press(page, /^back$/i);
    await expect(page.getByRole('button', { name: /quick race/i })).toBeVisible();
  }
  await press(page, /how to drive/i);
  await expect(page.getByRole('button', { name: /skip step/i })).toBeVisible();
  expect(problems).toEqual([]);
});

test('keeps every way on within reach on a phone on its side', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  const problems = await open(page);
  for (const name of [/quick race/i, /^championship/i, /how to drive/i, /^settings/i])
    await expect(page.getByRole('button', { name }).first()).toBeInViewport({ ratio: 1 });
  await press(page, /^championship/i);
  await press(page, /start series/i);
  await expect(page.getByRole('button', { name: /^round 1/i })).toBeInViewport({ ratio: 1 });
  // Giving up a series asks first, and staying is one press away.
  await press(page, /abandon series/i);
  await press(page, /keep racing/i);
  await expect(page.getByRole('button', { name: /^round 1/i })).toBeInViewport({ ratio: 1 });
  expect(problems).toEqual([]);
});

test('gets a gamepad into the garage and the lessons, and out again', async ({ page }) => {
  await page.addInitScript(() => {
    const buttons = Array.from({ length: 17 }, () => ({ value: 0 }));
    const pad = { index: 0, id: 'test pad', connected: true, axes: [0, 0, 0, 0], buttons };
    Object.assign(window, { pad });
    navigator.getGamepads = () => [pad as unknown as Gamepad];
  });
  const tap = async (button: number): Promise<void> => {
    for (const value of [1, 0]) {
      await page.evaluate(([i, v]) => ((window as unknown as { pad: { buttons: { value: number }[] } }).pad.buttons[i] = { value: v }), [button, value] as const);
      // The game reads the pad once a frame, however long a frame takes on a busy machine. Held for more
      // frames than needed, slow ones add up to the 0.4 s after which a direction repeats and skips a button.
      await page.evaluate(async () => {
        for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
      });
    }
  };
  const [A, B, START, DOWN] = [0, 1, 9, 13];
  const go = async (name: RegExp): Promise<void> => {
    const target = page.getByRole('button', { name }).first();
    // At most once round the longest list, the main menu.
    for (let i = 0; i < 20 && !(await target.evaluate((n) => n === document.activeElement)); i++) await tap(DOWN);
    await expect(target).toBeFocused();
    await tap(A);
  };
  const problems = await open(page);
  await expect(page.getByRole('button', { name: /quick race/i })).toBeVisible();
  await go(/^garage/i);
  await expect(page.locator('.g-name')).toHaveText('Skitter');
  await tap(A);
  await expect(page.locator('.g-name')).not.toHaveText('Skitter');
  await tap(B);
  await go(/^how to drive/i);
  await expect(page.locator('.hud-clock-v')).toHaveText(/0:0[1-9]/, { timeout: 20_000 });
  await tap(START);
  await go(/leave the lesson/i);
  await expect(page.getByRole('button', { name: /quick race/i })).toBeVisible();
  expect(problems).toEqual([]);
});

test('puts the player on marshal duty, on foot, with a pause and a way home', async ({ page }) => {
  const problems = await open(page);
  await press(page, /^marshal duty/i);
  await press(page, /take your post/i);
  await expect(page.locator('.duty')).toBeVisible();
  await expect(page.locator('.hud')).toHaveCount(0);
  await expect(page.locator('.duty-clock')).toContainText(/2:2\d/, { timeout: 20_000 });
  // The picture follows the marshal, so running changes it.
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(1200);
  await page.keyboard.up('KeyD');
  expect(await colours(page)).toBeGreaterThan(40);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  await expect(page.locator('.duty')).toBeHidden();
  await press(page, /quit to menu/i);
  await expect(page.getByRole('button', { name: /quick race/i })).toBeVisible();
  await expect(page.locator('.duty')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('lets the player into the jump yard and out again', async ({ page }) => {
  const problems = await open(page);
  await press(page, /^freestyle/i);
  await press(page, /into the yard/i);
  await expect(page.locator('.jam-score')).toBeVisible();
  await expect(page.locator('.jam-score')).toContainText(/6th of 6/i);
  await expect(page.locator('.hud-order')).toBeHidden();
  await page.keyboard.down('KeyW');
  await expect(page.locator('.jam-call')).toBeVisible({ timeout: 25_000 });
  await page.keyboard.up('KeyW');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  await press(page, /quit to menu/i);
  await expect(page.locator('.jam')).toHaveCount(0);
  // Once more with a friend: a board for each, side by side, and a car that answers to the arrow keys.
  await press(page, /^freestyle/i);
  await page.locator('[data-key="guest:nitro"]').click();
  await press(page, /into the yard/i);
  const boards = page.locator('.jam-score');
  await expect(boards).toHaveCount(2);
  await expect(boards.nth(1)).toBeVisible();
  const [one, two] = [await boards.nth(0).boundingBox(), await boards.nth(1).boundingBox()];
  expect(two?.x ?? 0).toBeGreaterThan((one?.x ?? 0) + (one?.width ?? 0));
  await page.keyboard.down('ArrowUp');
  await expect(page.locator('.hud-speed').nth(1)).toHaveText(/^[1-9]\d/, { timeout: 25_000 });
  await page.keyboard.up('ArrowUp');
  await expect(page.locator('.hud-speed').nth(0)).toHaveText(/^\D*0/);
  await page.keyboard.press('Escape');
  await press(page, /quit to menu/i);
  expect(problems).toEqual([]);
});

test('runs a pass on drag night, from the tree to the slip', async ({ page }) => {
  const problems = await open(page);
  await press(page, /^drag night/i);
  await press(page, /to the start/i);
  await expect(page.locator('.hud-order')).toBeHidden();
  // Full throttle long before the green: that is a red light, and the end of the night.
  await page.keyboard.down('KeyW');
  await expect(page.getByRole('heading', { name: 'Quarterfinal' }).first()).toBeVisible({ timeout: 40_000 });
  await page.keyboard.up('KeyW');
  await expect(page.locator('.headline')).toContainText(/red light/i);
  await expect(page.getByRole('button', { name: /another night/i })).toBeFocused();
  await press(page, /^menu/i);
  await expect(page.getByRole('button', { name: /quick race/i })).toBeVisible();
  expect(problems).toEqual([]);
});

test('sets off on a rally with the notes in sight, and warns before it is given up', async ({ page }) => {
  const problems = await open(page);
  await press(page, /^rally/i);
  await press(page, /to the first stage/i);
  await expect(page.locator('.notes-card.is-next b')).toHaveText(/hairpin/i, { timeout: 40_000 });
  await page.keyboard.press('Escape');
  await expect(page.getByText(/ends your rally/i)).toBeVisible();
  await expect(page.getByRole('button', { name: /^restart/i })).toHaveCount(0);
  await press(page, /quit to menu/i);
  await expect(page.getByRole('button', { name: /quick race/i })).toBeVisible();
  expect(problems).toEqual([]);
});

test('takes the crawler to the boulders and is judged there', async ({ page }) => {
  const problems = await open(page);
  await press(page, /^rock crawl/i);
  await expect(page.locator('.plan .gate').first()).toBeVisible();
  await press(page, /to the first gate/i);
  // Backwards as soon as the car is free to go: that is the first point.
  await page.keyboard.down('KeyS');
  await expect(page.getByText(/reverse/i).first()).toBeVisible({ timeout: 40_000 });
  await page.keyboard.up('KeyS');
  await expect(page.locator('.hud-order')).toBeHidden();
  expect(problems).toEqual([]);
});

test('goes to a drift night, and drifts there with two keys', async ({ page }) => {
  const problems = await open(page);
  await press(page, /^drift night/i);
  await expect(page.getByText(/hana sorel/i)).toBeVisible();
  await press(page, /to the start/i);
  await expect(page.locator('.drift-mark')).toHaveCount(7);
  await page.keyboard.down('KeyW');
  // From side to side down the straight, until the tail comes round.
  const swing = async (): Promise<void> => {
    for (const key of ['KeyD', 'KeyA']) {
      await page.keyboard.down(key);
      const out = await page.locator('.drift-cell.is-on').waitFor({ timeout: 700 }).then(() => true, () => false);
      await page.keyboard.up(key);
      if (out) return;
    }
    throw new Error('no drift yet');
  };
  await expect(swing).toPass({ timeout: 40_000, intervals: [0] });
  await page.keyboard.up('KeyW');
  await expect(page.locator('.hud-order')).toBeHidden();
  expect(problems).toEqual([]);
});

test('goes into a twin battle behind somebody of the club, and quits it', async ({ page }) => {
  const problems = await open(page);
  await press(page, /^drift night/i);
  await press(page, /^twin battle/i);
  await expect(page.getByRole('button', { name: /gus okoro/i })).toBeVisible();
  await press(page, /to the start/i);
  await expect(page.getByText(/^you chase/i)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText(/ends the battle/i)).toBeVisible();
  await press(page, /quit to menu/i);
  await expect(page.getByRole('button', { name: /^drift night/i })).toBeVisible();
  expect(problems).toEqual([]);
});

test('says what is wrong when there is no 3D graphics', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  const problems = await open(page);
  await expect(page.getByRole('alertdialog', { name: 'No 3D graphics' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reload' })).toBeFocused();
  expect(problems).toEqual([]);
});

test('offers a fresh start when the graphics card drops out', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('button', { name: /quick race/i })).toBeVisible();
  await page.evaluate(() => {
    const view = document.querySelector<HTMLCanvasElement>('#view');
    view?.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
  });
  await expect(page.getByRole('alertdialog', { name: 'The picture was lost' })).toBeVisible();
  await press(page, 'Reload');
  await expect(page.getByRole('button', { name: /quick race/i })).toBeVisible();
});

test('counts the driver back in after a pause on the move', async ({ page }) => {
  const problems = await open(page);
  await press(page, /quick race/i);
  await press(page, /start race/i);
  // Held on the grid, the car leaves with the tone.
  await page.keyboard.down('KeyW');
  await expect.poll(() => speed(page), { timeout: 20_000 }).toBeGreaterThan(20);
  await page.keyboard.press('Escape');
  const paused = page.getByRole('dialog', { name: 'Paused' });
  await expect(paused).toBeVisible();
  const clock = await page.locator('.hud-clock-v').innerText();
  const count = page.locator('.hud-call.is-resume');
  await press(page, 'Resume');
  await expect(count).toBeVisible();
  await expect(paused).toBeHidden();
  // Pausing again breaks the count off.
  await page.keyboard.press('Escape');
  await expect(paused).toBeVisible();
  await expect(count).toBeHidden();
  expect(await page.locator('.hud-clock-v').innerText()).toBe(clock);
  await page.keyboard.press('Escape');
  await expect(count).toBeVisible();
  await expect(count).toBeHidden({ timeout: 10_000 });
  await expect(page.locator('.hud-clock-v')).not.toHaveText(clock);
  expect(problems).toEqual([]);
});

test('takes a photo of the replay, framed by hand, in 4K', async ({ page }) => {
  const problems = await open(page);
  await press(page, /free practice/i);
  await press(page, /go practise/i);
  await page.keyboard.down('KeyW');
  await expect.poll(() => speed(page), { timeout: 20_000 }).toBeGreaterThan(10);
  await page.keyboard.up('KeyW');
  // A replay takes three seconds of driving, which a slow computer needs longer for.
  const replay = page.getByRole('button', { name: /replay/i });
  await expect(async () => {
    await page.waitForTimeout(3000);
    await page.keyboard.press('Escape');
    if (await replay.isVisible()) return;
    await page.keyboard.press('Escape');
    throw new Error('nothing to replay yet');
  }).toPass({ timeout: 60_000 });
  await replay.click();
  await press(page, /^photo$/i);
  const panel = page.locator('.photo-panel');
  await expect(panel).toBeVisible();
  await expect(page.locator('.replay-bar')).toBeHidden();
  await page.getByRole('slider', { name: 'Lens' }).fill('0.9');
  await expect(panel).toContainText('157 mm', { ignoreCase: true });
  await press(page, /format: wide/i);
  const saved = page.waitForEvent('download');
  await page.keyboard.press('Space');
  const file = await (await saved).path();
  // The size stands at the head of a PNG.
  const head = readFileSync(file);
  const [width, height] = [head.readUInt32BE(16), head.readUInt32BE(20)];
  expect(width / height).toBeCloseTo(1.5, 2);
  expect(width).toBeGreaterThan(2000);
  await expect(panel).toContainText('Saved', { ignoreCase: true });
  // One step back is the replay, the next one leaves it.
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(page.locator('.replay-bar')).toBeVisible();
  expect(await colours(page)).toBeGreaterThan(40);
  await page.keyboard.press('Escape');
  await expect(page.locator('.replay-bar')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('fills the screen with a key, and pauses the race when the browser ends it', async ({ page, browserName }) => {
  test.skip(browserName === 'firefox' && process.platform === 'linux', 'Xvfb has no window manager, and without one Firefox never answers, not even on an empty page');
  const problems = await open(page);
  test.skip(!(await page.evaluate(() => document.fullscreenEnabled)), 'this browser has no full screen here');
  const full = (): Promise<boolean> => page.evaluate(() => !!document.fullscreenElement);
  await press(page, /^settings/i);
  await press(page, /^graphics$/i);
  await page.keyboard.press('KeyF');
  await expect.poll(full).toBe(true);
  const field = page.locator('.field', { hasText: 'Full screen' });
  await expect(field.getByRole('button', { name: 'On' })).toHaveAttribute('aria-pressed', 'true');
  await press(page, /^back$/i);
  await press(page, /quick race/i);
  await press(page, /start race/i);
  await expect(page.locator('.hud')).toBeVisible();
  const paused = page.getByRole('dialog', { name: 'Paused' });
  // Out by the player's own key: the race goes on. Out by the browser: it waits.
  await page.keyboard.press('KeyF');
  await expect.poll(full).toBe(false);
  await expect(paused).toBeHidden();
  await page.keyboard.press('KeyF');
  await expect.poll(full).toBe(true);
  await page.evaluate(() => document.exitFullscreen());
  await expect(paused).toBeVisible();
  expect(problems).toEqual([]);
});

test('draws a layout, bends it and drives it', async ({ page }) => {
  const problems = await open(page);
  await press(page, /drawing board/i);
  const drive = page.getByRole('button', { name: 'Test drive' });
  await expect(drive).toBeEnabled();
  const points = page.locator('.tb-board .point');
  const box = async (i: number): Promise<{ x: number; y: number }> => {
    const b = await points.nth(i).boundingBox();
    if (!b) throw new Error('no point');
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  // One point dropped on another ties the track in a knot.
  const from = await box(8);
  const to = await box(1);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y - 20, { steps: 5 });
  await page.mouse.up();
  await expect(drive).toBeDisabled();
  await expect(page.locator('.tb-state li').first()).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(drive).toBeEnabled();
  await press(page, 'Test drive');
  await page.keyboard.down('KeyW');
  await expect.poll(() => speed(page), { timeout: 20_000 }).toBeGreaterThan(15);
  await page.keyboard.up('KeyW');
  await page.keyboard.press('Escape');
  await press(page, 'Drawing board');
  await expect(page.getByLabel('Name of the layout')).toHaveValue('Layout 1');
  expect(problems).toEqual([]);
});
