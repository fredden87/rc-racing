import { defineConfig } from '@playwright/test';
import { gpuArgs, gpuEnv } from './scripts/gpu.mjs';

const env = Object.fromEntries(Object.entries({ ...process.env, ...gpuEnv }).flatMap(([k, v]) => (v === undefined ? [] : [[k, v]])));

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  workers: 3,
  fullyParallel: true,
  reporter: 'list',
  use: { viewport: { width: 1280, height: 720 } },
  projects: [
    {
      name: 'chrome',
      use: {
        channel: 'chrome',
        launchOptions: {
          env,
          args: [...gpuArgs, '--autoplay-policy=no-user-gesture-required'],
        },
      },
    },
    // `npm run e2e:firefox` and `npm run e2e:webkit` (Safari's engine). Their browsers are downloaded once, see AGENTS.md.
    // Without a window Firefox has no WebGL on Linux: there it needs a display, real or from xvfb-run.
    { name: 'firefox', use: { browserName: 'firefox', viewport: { width: 960, height: 540 }, headless: process.platform !== 'linux', launchOptions: { env, firefoxUserPrefs: { 'webgl.force-enabled': true } } } },
    { name: 'webkit', use: { browserName: 'webkit', viewport: { width: 960, height: 540 } } },
  ],
});
