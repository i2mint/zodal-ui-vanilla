// Browser check for the labelled rows: what jsdom cannot show, because it has no layout, no pointer
// capture, no scrolling and no top layer. In headless Chromium, with real touch input sent through
// the DevTools protocol: a short swipe, a full swipe, a swipe taken back, a vertical drag that
// scrolls, releases outside the row, the row's menu as a modal, and a right-to-left page.
//
// Run: pnpm test:browser (needs a Chromium for playwright-core: `pnpm exec playwright-core install
// chromium-headless-shell` once). Not part of `pnpm test`, so CI does not run it.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { build } from 'tsup';
import { chromium } from 'playwright-core';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PHONE = { width: 390, height: 700 };
const DESKTOP = { width: 1000, height: 700 };
const ROWS = 30;
/** Past half the width of the revealed buttons, so the row opens however slow the swipe. */
const SHORT_PX = 160;
/** Past three quarters of the row. */
const FULL_PX = 330;
/** The stylesheet's transition (180 ms), and some room. */
const SETTLED_MS = 300;

const out = mkdtempSync(join(tmpdir(), 'labelled-rows-'));
let browser;
let failures = 0;
const check = (name, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`}`);
  if (!ok) failures += 1;
};

/** A page with a list of rows, and what a check asks of it. */
async function open({ dir = 'ltr', viewport = PHONE, touch = true, script }) {
  const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('pageerror', (error) => check(`no error on the page (${error.message})`, false, true));
  await page.setContent(`<!doctype html><html dir="${dir}"><head><meta name="viewport" content="width=device-width">
    <style>body { margin: 0; padding: 10px; } .title { height: 60px; border: 0; background: none; text-align: start; }</style>
    </head><body><button id="before">Before</button><div id="list"></div></body></html>`);
  await page.addScriptTag({ content: script });
  await page.evaluate(({ count, mouse }) => {
    const rows = ZodalLabelledRows.createLabelledRows({ mouse });
    for (let i = 0; i < count; i++) {
      const title = document.createElement('button');
      title.className = 'title';
      title.textContent = `Item ${i}`;
      title.addEventListener('click', () => { window.pressed = i; });
      document.querySelector('#list').append(rows.wrapRow(`r${i}`, title, { title: `Item ${i}` }));
    }
    window.rows = rows;
  }, { count: ROWS, mouse: !touch });
  const cdp = await context.newCDPSession(page);
  const row = (id) => page.locator(`[data-labelled-id="${id}"]`);
  const touchAt = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  /** A finger pressed near the edge the swipe moves away from, and moved through `path` (offsets from there), `then` run before it lifts. */
  const finger = async (id, path, then) => {
    const box = await row(id).boundingBox();
    const from = { x: box.x + box.width / 2 - Math.sign(path[0][0]) * box.width * 0.45, y: box.y + box.height / 2 };
    await touchAt('touchStart', from.x, from.y);
    let last = [0, 0];
    for (const to of path) {
      for (let step = 1; step <= 8; step++) {
        await touchAt('touchMove', from.x + last[0] + ((to[0] - last[0]) * step) / 8, from.y + last[1] + ((to[1] - last[1]) * step) / 8);
        await page.waitForTimeout(16);
      }
      last = to;
    }
    const during = await then?.();
    await touchAt('touchEnd');
    await page.waitForTimeout(SETTLED_MS);
    return during;
  };
  return {
    page,
    row,
    finger,
    flag: (id, name) => row(id).getAttribute(name),
    labels: (id) => page.evaluate((of) => rows.labelsOf(of), id),
    /** How far the row's content has moved, as drawn. */
    shift: async (id) => Math.round((await row(id).locator('.zodal-swipe-content').boundingBox()).x - (await row(id).boundingBox()).x),
    close: () => context.close(),
  };
}

async function swipes(script) {
  const p = await open({ script });
  await p.finger('r0', [[-SHORT_PX, 0]]);
  check('a short swipe opens the row', await p.flag('r0', 'data-open'), 'trailing');
  const bar = await p.row('r0').locator('[data-side="trailing"]').boundingBox();
  check('its content has moved by the width of the buttons', await p.shift('r0'), -Math.round(bar.width));
  const done = p.row('r0').locator('[data-action="apply:archive/done"]');
  await done.tap();
  check('a tap on a revealed button runs it', await p.labels('r0'), ['archive/done']);

  const armed = await p.finger('r1', [[-FULL_PX, 0]], async () => [await p.flag('r1', 'data-armed'), await p.labels('r1')]);
  check('a full swipe is armed before the finger lifts, and has done nothing yet', armed, ['trailing', []]);
  check('lifting it runs the main action', await p.labels('r1'), ['archive']);
  check('and closes the row', [await p.flag('r1', 'data-open'), await p.shift('r1')], [null, 0]);

  await p.finger('r2', [[-FULL_PX, 0], [-4, 0]]);
  check('a full swipe taken back does nothing', [await p.labels('r2'), await p.flag('r2', 'data-open'), await p.shift('r2')], [[], null, 0]);

  await p.finger('r3', [[SHORT_PX, 0]]);
  check('a swipe the other way opens the other side', await p.flag('r3', 'data-open'), 'leading');
  await p.finger('r4', [[-SHORT_PX, 0]]);
  check('opening a row closes the one that was open', [await p.flag('r3', 'data-open'), await p.flag('r4', 'data-open')], [null, 'trailing']);
  await p.close();
}

async function scrolling(script) {
  const p = await open({ script });
  await p.finger('r6', [[-3, -250]]);
  check('a vertical drag scrolls the page', (await p.page.evaluate(() => scrollY)) > 100, true);
  check('and leaves the row alone', [await p.flag('r6', 'data-open'), await p.flag('r6', 'data-dragging'), await p.shift('r6'), await p.labels('r6')], [null, null, 0, []]);
  await p.close();
}

async function wandering(script) {
  const p = await open({ script });
  await p.page.evaluate(() => scrollTo(0, 60)); // room to scroll both ways
  const box = await p.row('r4').boundingBox();
  const at = await p.finger('r4', [[-60, 0], [-SHORT_PX, -box.height * 2]], () => p.page.evaluate(() => scrollY));
  check('a swipe that wanders off the row does not scroll the page', at, 60);
  check('and is not lost: released over another row, it opens its own', [await p.flag('r4', 'data-open'), await p.flag('r2', 'data-open')], ['trailing', null]);
  await p.finger('r2', [[-FULL_PX, 0]]);
  check('and the next swipe works', await p.labels('r2'), ['archive']);
  await p.close();
}

async function mouse(script) {
  const p = await open({ script, viewport: DESKTOP, touch: false });
  const box = await p.row('r1').boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await p.page.mouse.move(x, y);
  await p.page.mouse.down();
  await p.page.mouse.move(x - 2, y); // too little to be a swipe: the row has not taken the pointer
  await p.page.mouse.move(x - 2, y + box.height * 3);
  await p.page.mouse.up();
  await p.page.mouse.move(x, y);
  await p.page.mouse.move(x - 200, y, { steps: 5 });
  check('a press let go outside the row is over: the row does not follow the mouse', [await p.flag('r1', 'data-dragging'), await p.shift('r1')], [null, 0]);
  await p.page.mouse.move(x, y);
  await p.page.mouse.down();
  await p.page.mouse.move(x - SHORT_PX, y, { steps: 8 });
  await p.page.mouse.move(x - SHORT_PX, y + box.height * 3, { steps: 8 });
  check('a mouse drag holds the row while it is outside', await p.flag('r1', 'data-dragging'), 'trailing');
  await p.page.mouse.up();
  check('and ends there', [await p.flag('r1', 'data-dragging'), await p.flag('r1', 'data-open')], [null, 'trailing']);
  await p.close();
}

async function menu(script) {
  const p = await open({ script });
  const more = p.row('r2').locator('.zodal-row-more');
  const under = await p.row('r1').boundingBox();
  await more.tap();
  await p.page.waitForTimeout(SETTLED_MS);
  const sheet = p.page.locator('dialog.zodal-sheet');
  const box = await sheet.boundingBox();
  check('on a phone the menu is a sheet: the full width, at the bottom', [box.x, box.width, Math.round(box.y + box.height)], [0, PHONE.width, PHONE.height]);
  const inside = () => p.page.evaluate(() => { const at = document.activeElement; return at === document.body ? 'none' : at.closest('dialog') ? 'menu' : 'page'; });
  check('it takes the focus', await inside(), 'menu');
  const stops = new Set();
  const kept = new Set(); // the entries the focus was on
  const count = await sheet.locator('button').count();
  for (const key of ['Tab', 'Shift+Tab']) {
    for (let i = 0; i < count + 3; i++) {
      await p.page.keyboard.press(key);
      const at = await inside();
      stops.add(at);
      if (at === 'menu') kept.add(await p.page.evaluate(() => document.activeElement.textContent));
    }
  }
  check('the focus never reaches the page behind it', stops.has('page'), false);
  check('and does move in the menu', kept.size > 1, true);
  check('the page behind it cannot be pressed', await p.page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('.zodal-swipe') === null, { x: under.x + 20, y: under.y + 20 }), true);
  await p.page.keyboard.press('Escape');
  check('Escape closes it', await sheet.count(), 0);
  check('and gives the focus back to its button', await more.evaluate((el) => el === document.activeElement), true);
  await more.tap();
  await p.page.touchscreen.tap(under.x + 20, under.y + under.height / 2); // over a row's title
  check('a press outside closes it, and presses nothing', [await sheet.count(), await p.page.evaluate(() => window.pressed ?? null)], [0, null]);
  await p.close();
}

async function panel(script, dir) {
  const p = await open({ script, dir, viewport: DESKTOP, touch: false });
  await p.page.addStyleTag({ content: '#list { width: 400px; margin: 0 auto; }' }); // room on both sides, so the window's edge does not place the menu
  const more = p.row('r1').locator('.zodal-row-more');
  await more.click();
  const [at, box] = [await more.boundingBox(), await p.page.locator('dialog.zodal-sheet').boundingBox()];
  const gap = dir === 'rtl' ? box.x - at.x : box.x + box.width - (at.x + at.width);
  check(`${dir}: on a wide window the menu hangs from its button, end edge on end edge`, [Math.abs(gap) <= 8, Math.round(box.y - (at.y + at.height))], [true, 0]);
  check(`${dir}: and is all in the window`, box.x >= 0 && box.x + box.width <= DESKTOP.width && box.y + box.height <= DESKTOP.height, true);
  await p.close();
}

/**
 * The old copy command, on a page with no async clipboard (not a secure context), from the row menu,
 * read back by pasting: jsdom has no clipboard and no inertness behind a modal.
 */
async function copying(script) {
  const server = createServer((_request, response) => response.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><button id="open">Open</button><textarea id="pasted">OLD</textarea>'));
  await new Promise((listening) => server.listen(0, '127.0.0.1', listening));
  const remote = await chromium.launch({ args: ['--host-resolver-rules=MAP insecure.test 127.0.0.1'] });
  try {
    for (const press of ['with the focus', 'without the focus, as in Safari']) {
      const context = await remote.newContext();
      const page = await context.newPage();
      await page.goto(`http://insecure.test:${server.address().port}/`);
      await page.addScriptTag({ content: script });
      // An open dialog nobody sees must not take the copy.
      await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div style="display:none"><dialog open>x</dialog></div>'));
      await page.click('#pasted');
      await page.keyboard.press('ControlOrMeta+A');
      await page.keyboard.press('ControlOrMeta+C'); // the clipboard holds OLD
      await page.evaluate((focused) => {
        document.querySelector('#open').onclick = () => {
          const rows = ZodalLabelledRows.createLabelledRows({
            rowActions: () => [{ id: 'copy', name: 'Copy', keepOpen: true }],
            onRowAction: (_id, _action, handle) => void ZodalLabelledRows.copyAction({ text: 'NEW' })(handle),
          });
          window.sheet = rows.openMenu('a', { title: 'A' });
          if (!focused) sheet.element.addEventListener('mousedown', (event) => { event.preventDefault(); document.activeElement.blur(); });
        };
      }, press === 'with the focus');
      await page.click('#open');
      await page.click('[data-action="copy"]');
      check(`copy ${press}: the row says so`, await page.locator('[data-action="copy"] .zodal-sheet-text').textContent(), 'Copied');
      await page.evaluate(() => sheet.close());
      await page.fill('#pasted', '');
      await page.keyboard.press('ControlOrMeta+V');
      check(`copy ${press}: and the text is on the clipboard`, await page.inputValue('#pasted'), 'NEW');
      await context.close();
    }
  } finally {
    await remote.close();
    server.close();
  }
}

async function rightToLeft(script) {
  const p = await open({ script, dir: 'rtl' });
  await p.finger('r0', [[SHORT_PX, 0]]);
  const bar = await p.row('r0').locator('[data-side="trailing"]').boundingBox();
  check('rtl: a swipe to the right opens the trailing side, and the content follows the finger', [await p.flag('r0', 'data-open'), await p.shift('r0')], ['trailing', Math.round(bar.width)]);
  await p.row('r0').locator('[data-action="apply:archive"]').tap();
  check('rtl: its button is where it is drawn', await p.labels('r0'), ['archive']);
  await p.finger('r1', [[-FULL_PX, 0]]);
  check('rtl: a full swipe to the left runs the leading action', await p.labels('r1'), ['saved']);
  await p.close();
}

try {
  await build({ entry: { page: join(root, 'src/iife.ts') }, outDir: out, format: ['iife'], globalName: 'ZodalLabelledRows', noExternal: [/.*/], silent: true, config: false, dts: false });
  const script = readFileSync(join(out, 'page.global.js'), 'utf8');
  browser = await chromium.launch();
  await Promise.all([swipes(script), scrolling(script), wandering(script), mouse(script), menu(script), panel(script, 'ltr'), panel(script, 'rtl'), rightToLeft(script)]);
  await copying(script); // alone: it uses the machine's one clipboard
} finally {
  await browser?.close();
  rmSync(out, { recursive: true, force: true }); // the folder this script made
}
if (failures > 0) {
  console.error(`${failures} check(s) failed.`);
  process.exit(1);
}
