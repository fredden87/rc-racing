import { defineConfig } from '@playwright/test';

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
          args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
        },
      },
    },
    // Safari's engine: `npm run e2e:webkit`. Its browser is downloaded once, see AGENTS.md.
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
});
