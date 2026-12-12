import { readFileSync } from 'node:fs';
import { defineConfig } from 'tsup';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { name: string; version: string };
const uiVersion = (JSON.parse(readFileSync(new URL('./node_modules/@zodal/ui/package.json', import.meta.url), 'utf8')) as { version: string }).version;
/**
 * The one-file build is made to be copied out of the package, where LICENSE and NOTICE do not
 * follow: it carries its own notice, and its version, on its first line.
 */
const IIFE_BANNER = `/*! ${pkg.name} ${pkg.version} (labelled rows) · MIT · Copyright (c) 2026 Thor Whalen · https://github.com/i2mint/zodal-ui-vanilla · bundles @zodal/ui ${uiVersion} logic · Apache-2.0 · Copyright 2026 Thor Whalen · https://www.apache.org/licenses/LICENSE-2.0 */`;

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
    banner: { js: IIFE_BANNER },
    sourcemap: false,
    clean: false,
  },
]);
