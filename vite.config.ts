import { fileURLToPath } from 'node:url';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { defineConfig } from 'vitest/config';
import { bundleTests } from './scripts/bundle-tests';

const alias = { '@': fileURLToPath(new URL('./src', import.meta.url)) };

export default defineConfig({
  plugins: [viteSingleFile(), bundleTests(alias)],
  resolve: { alias },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
  // One worker per physical core: more only get in each other's way.
  test: { include: ['src/**/*.test.ts'], environment: 'node', testTimeout: 60_000, maxWorkers: '50%' },
});
