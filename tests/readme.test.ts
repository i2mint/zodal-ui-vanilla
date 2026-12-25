/** The README's examples: each TypeScript one compiles under `strict`, and the import map names this version. */

import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const root = join(import.meta.dirname, '..');
const readme = readFileSync(join(root, 'README.md'), 'utf-8');
const { version, peerDependencies } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf-8'));

/** In a part of a program: a name that is not declared (`Cannot find name`, `No value exists in scope`), and a parameter that is `any` for it. */
const OF_THE_SURROUNDINGS = new Set([2304, 2552, 18004, 7006, 7031]);
/** Packages an example uses that this one does not install. */
const ELSEWHERE = /^Cannot find module '@zodal\/store/;

it('the TypeScript examples compile under strict: the first as it is, the others but for the names they take from an app', () => {
  const examples = [...readme.matchAll(/^```(?:typescript|ts)\n(.*?)^```/gms)].map(([, code], i) => [join(root, `README.${i}.ts`), code!] as const);
  expect(examples.length).toBeGreaterThan(3);
  const files = new Map(examples);
  const options: ts.CompilerOptions = {
    strict: true, noEmit: true, skipLibCheck: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
    moduleDetection: ts.ModuleDetectionKind.Force, lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'], types: [], paths: { '@zodal/ui-vanilla': [join(root, 'src/index.ts')] },
  };
  const host = ts.createCompilerHost(options);
  const { fileExists, readFile, getSourceFile } = host;
  host.fileExists = (name) => files.has(name) || fileExists(name);
  host.readFile = (name) => files.get(name) ?? readFile(name);
  host.getSourceFile = (name, target, ...rest) => (files.has(name) ? ts.createSourceFile(name, files.get(name)!, target) : getSourceFile(name, target, ...rest));
  const errors = ts.getPreEmitDiagnostics(ts.createProgram([...files.keys()], options, host))
    .filter((d) => d.file?.fileName === examples[0]![0] || !(OF_THE_SURROUNDINGS.has(d.code) || ELSEWHERE.test(ts.flattenDiagnosticMessageText(d.messageText, ''))))
    .map((d) => `${d.file?.fileName.slice(root.length + 1)}: ${ts.flattenDiagnosticMessageText(d.messageText, '\n')}`);
  expect(errors).toEqual([]);
}, 60_000);

it('the import map names versions that go together', () => {
  const pinned = Object.fromEntries([...readme.matchAll(/https:\/\/esm\.sh\/(@zodal\/[a-z-]+)@([\d.]+)/g)].map(([, name, at]) => [name, at]));
  const minor = (of: string) => of.replace(/^\^/, '').split('.').slice(0, 2).join('.');
  expect(pinned).toEqual({ '@zodal/ui-vanilla': minor(version), '@zodal/core': minor(peerDependencies['@zodal/core']), '@zodal/ui': minor(peerDependencies['@zodal/ui']) });
});
