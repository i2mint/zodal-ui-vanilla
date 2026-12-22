/**
 * The one-file build: labelled rows for a page with no bundler, as the global `ZodalLabelledRows`.
 *
 * A static page inlines `dist/labelled-rows.iife.js` and gets the controller, the swipe row, the
 * row menu, the styles and the label logic. It contains no Zod: this entry must
 * never import `./index.js` (the registry pulls `@zodal/ui`, which pulls Zod), only modules that
 * reach at most `@zodal/ui/logic` (so not `./copy.js` or `./press.js`, which reach `@zodal/ui` for the feedback numbers). `scripts/check-iife.mjs` fails the build when that slips.
 */

export * as logic from '@zodal/ui/logic';
export { createLabelledRows, announcePolitely, DEFAULT_LABELLED_KEYS } from './labelled/labelled-rows.js';
export { createSwipeRow, closeOpenSwipeRow } from './labelled/swipe-row.js';
export { openLabelSheet } from './labelled/label-sheet.js';
export { copyAction } from './labelled/copy-action.js';
export { copyText } from './copy-text.js';
export { LABELLED_CSS, installLabelledStyles } from './labelled/styles.js';
export { DEFAULT_LABELLED_MESSAGES } from './labelled/messages.js';
