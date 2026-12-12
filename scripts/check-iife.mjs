// The one-file build must stay small and free of Zod: a page inlines it whole.
// Run after `tsup` (it is part of `pnpm build`).
import { readFileSync } from 'node:fs';

const MAX_BYTES = 60_000;
const file = new URL('../dist/labelled-rows.iife.js', import.meta.url);
const text = readFileSync(file, 'utf8');
const problems = [];
if (!text.includes('ZodalLabelledRows')) problems.push('the global ZodalLabelledRows is missing');
// Zod's own error and type names; none of them can appear in a build that does not bundle it.
for (const mark of ['ZodError', 'ZodType', '_zod', 'invalid_type']) {
  if (text.includes(mark)) problems.push(`it contains "${mark}": something imported Zod (src/iife.ts must not reach src/index.ts or @zodal/ui's main entry)`);
}
if (text.length > MAX_BYTES) problems.push(`it is ${text.length} bytes, over the ${MAX_BYTES} budget`);
if (problems.length > 0) {
  console.error(`dist/labelled-rows.iife.js: ${problems.join('; ')}.`);
  process.exit(1);
}
console.log(`dist/labelled-rows.iife.js: ${text.length} bytes, no Zod.`);
