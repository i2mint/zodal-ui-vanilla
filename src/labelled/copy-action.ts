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
 * write that waited on anything is refused). Resolves to how the copy ended. Empty text copies
 * nothing and is a failure.
 */
export function copyAction({ text, done = 'Copied', failed = 'Could not copy', ms = COPIED_MS }: CopyActionOptions) {
  return (handle: RowActionHandle): Promise<CopyOutcome> => {
    const value = typeof text === 'function' ? text() : text;
    const copying = value ? copyText(value, null, handle.element.ownerDocument, handle.element) : Promise.resolve('failed' as const);
    return copying.then((outcome) => {
      handle.setText(outcome === 'copied' ? done : failed);
      if (outcome === 'copied') {
        handle.restoreOnUse?.();
        handle.closeAfter(ms);
      }
      return outcome;
    });
  };
}
