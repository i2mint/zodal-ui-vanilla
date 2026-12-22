/**
 * A row menu action that copies: the clipboard with its fallback, and the answer in the pressed row.
 */

import { COPIED_MS, copyText, type CopyOutcome } from '../copy-text.js';
import type { RowActionHandle } from './label-sheet.js';

export interface CopyActionOptions {
  /** What to copy, or a function giving it at press time. */
  text: string | (() => string);
  /** What the pressed row says once copied. Default: `'Copied'`. */
  done?: string;
  /** What it says when neither copy path works; the menu then stays open. Default: `'Could not copy'`. */
  failed?: string;
  /** How long `done` shows before the menu closes. */
  ms?: number;
}

/**
 * Answer a row's "Copy" action: `onRowAction: (id, action, handle) => copyAction({ text })(handle)`.
 * Declare the action with `keepOpen: true`, and call this synchronously in the press (a clipboard
 * write that waited on anything is refused). Resolves to how the copy ended.
 */
export function copyAction({ text, done = 'Copied', failed = 'Could not copy', ms = COPIED_MS }: CopyActionOptions) {
  return (handle: RowActionHandle): Promise<CopyOutcome> =>
    copyText(typeof text === 'function' ? text() : text).then((outcome) => {
      if (outcome === 'copied') {
        handle.setText(done);
        setTimeout(() => handle.close(), ms);
      } else {
        handle.setText(failed);
      }
      return outcome;
    });
}
