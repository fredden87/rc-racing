import type { Plugin } from 'vite';
import { build } from 'vite';

/**
 * Hands Vitest every test file as one bundle. Vitest wraps each module, and every call from one module into another
 * then goes through a getter: races took almost three times as long as in the game. The results are the same bit for bit.
 */
export const bundleTests = (alias: Record<string, string>): Plugin => ({
  name: 'bundle-tests',
  enforce: 'pre',
  apply: () => process.env['VITEST'] !== undefined,
  async load(id) {
    if (!id.endsWith('.test.ts')) return null;
    const result = await build({
      configFile: false,
      logLevel: 'error',
      resolve: { alias },
      build: {
        ssr: id,
        write: false,
        minify: false,
        sourcemap: true,
        target: 'es2022',
        rolldownOptions: { external: (source) => !/^[./@]|^\0/.test(source) || /^@(?!\/)/.test(source), output: { codeSplitting: false } },
      },
    });
    const output = Array.isArray(result) ? result[0]?.output : 'output' in result ? result.output : undefined;
    const chunk = output?.[0];
    if (chunk?.type !== 'chunk') throw new Error(`no bundle for ${id}`);
    // Watch mode has to see changes in what the test imports.
    for (const file of chunk.moduleIds) if (file !== id && file.startsWith('/')) this.addWatchFile(file);
    return { code: chunk.code, map: chunk.map };
  },
});
