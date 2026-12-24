import js from '@eslint/js';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import importX from 'eslint-plugin-import-x';
import tseslint from 'typescript-eslint';

// Slice boundaries (see AGENTS.md, "Architecture").
const deepSlice = {
  regex: '^@/features/[^/]+/.+',
  message: "Import another slice through its index.ts: '@/features/<slice>'.",
};
const climbing = {
  regex: '^(\\.\\./){2,}',
  message: "Use '@/shared' or '@/features/<slice>' outside your own folder.",
};
const rendering = {
  regex: '^(three|postprocessing|n8ao|@/shared/render)(/.*)?$',
  message: 'Simulation code must run without Three.js. Put rendering in view/ or ui/.',
};
const anyFeature = { regex: '^@/(features|app)(/.*)?$', message: 'shared/ never imports from features/ or app/.' };
const appImport = { regex: '^@/app(/.*)?$', message: 'Slices never import from app/.' };

const domGlobals = ['window', 'document', 'localStorage', 'navigator', 'requestAnimationFrame', 'AudioContext'].map(
  (name) => ({ name, message: 'Simulation code must run without the DOM. Put this in view/, ui/ or audio code.' }),
);
const nondeterminism = [
  { object: 'Math', property: 'random', message: 'Use a seeded Rng from @/shared.' },
  { object: 'Date', property: 'now', message: 'Simulation time comes from the fixed clock.' },
];

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'screenshots', 'test-results', 'playwright-report'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts'],
    plugins: { 'import-x': importX },
    settings: { 'import-x/resolver-next': [createTypeScriptImportResolver({ project: './tsconfig.json' })] },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': ['error', { 'ts-ignore': true, 'ts-expect-error': true, 'ts-nocheck': true }],
      '@typescript-eslint/consistent-type-imports': 'error',
      'import-x/no-cycle': ['error', { ignoreExternal: true }],
      'no-restricted-imports': ['error', { patterns: [deepSlice, climbing] }],
      eqeqeq: 'error',
    },
  },
  {
    files: ['src/shared/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: [anyFeature] }] },
  },
  {
    // Everything in a slice is simulation or data code unless it lives in view/ or ui/.
    files: ['src/features/**/*.ts'],
    ignores: ['src/features/*/view/**', 'src/features/*/ui/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [deepSlice, climbing, rendering, appImport] }],
      'no-restricted-globals': ['error', ...domGlobals],
      'no-restricted-properties': ['error', ...nondeterminism],
    },
  },
  {
    files: ['src/features/*/view/**/*.ts', 'src/features/*/ui/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: [deepSlice, climbing, appImport] }] },
  },
  { files: ['scripts/**/*.mjs', '*.js'], languageOptions: { globals: { process: 'readonly', console: 'readonly', setTimeout: 'readonly', URL: 'readonly', performance: 'readonly' } } },
);
