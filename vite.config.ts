import { fileURLToPath } from 'node:url';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { defineConfig } from 'vitest/config';
import { bundleTests } from './scripts/bundle-tests.ts';

const alias = { '@': fileURLToPath(new URL('./src', import.meta.url)) };

export default defineConfig({
  plugins: [viteSingleFile(), bundleTests(alias)],
  resolve: { alias },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
  // No module cache: it goes by the test file alone, not by what is bundled into it, and would test yesterday's game.
  // One worker per physical core: more only get in each other's way.
  test: { include: ['src/**/*.test.ts'], environment: 'node', fsModuleCache: false, testTimeout: 60_000, maxWorkers: '50%' },
});
