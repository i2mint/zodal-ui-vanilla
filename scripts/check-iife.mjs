// The one-file build must stay small and free of Zod: a page inlines it whole.
// Run after `tsup` (it is part of `pnpm build`).
import { readFileSync } from 'node:fs';

const MAX_BYTES = 60_000;
const file = new URL('../dist/labelled-rows.iife.js', import.meta.url);
const text = readFileSync(file, 'utf8');
const problems = [];
if (!text.includes('ZodalLabelledRows')) problems.push('the global ZodalLabelledRows is missing');
// It is copied out of the package and inlined in pages: it must say what it is and under which licences, on its first line.
const first = text.slice(0, text.indexOf('\n') === -1 ? 400 : text.indexOf('\n'));
for (const mark of ['/*! @zodal/ui-vanilla ', 'MIT', 'Apache-2.0', 'Copyright']) {
  if (!first.includes(mark)) problems.push(`its first line lacks "${mark}" (the banner in tsup.config.ts)`);
}
// A page inlines it inside a script element.
if (/<\/script|<!--/i.test(text)) problems.push('it contains "</script" or "<!--", which would end the script element of a page that inlines it');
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
