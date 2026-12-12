import { defineConfig } from 'tsup';

export default defineConfig([
  {
    entry: ['src/index.ts'],
    format: ['cjs', 'esm'],
    dts: true,
    sourcemap: true,
    clean: true,
  },
  {
    // One file a page can inline, with no Zod inside (scripts/check-iife.mjs checks it).
    entry: { 'labelled-rows': 'src/iife.ts' },
    format: ['iife'],
    globalName: 'ZodalLabelledRows',
    outExtension: () => ({ js: '.iife.js' }),
    noExternal: [/.*/],
    minify: true,
    sourcemap: false,
    clean: false,
  },
]);
