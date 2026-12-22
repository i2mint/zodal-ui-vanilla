/**
 * Putting text on the clipboard, with no Zod behind it, so the one-file build can copy too
 * (`copy.ts` draws the control; `labelled/copy-action.ts` answers a row menu's action).
 */

/** How long "Copied" stays. A test holds it to `FEEDBACK_MS.flow + 600`: `@zodal/ui/logic` does not export the numbers in the releases this package accepts. */
export const COPIED_MS = 1600;

/** How a copy ended. */
export type CopyOutcome = 'copied' | 'selected' | 'failed';

/** The legacy copy path: a hidden, editable 16px textarea (iOS selects nothing in a read-only one). */
function copyByCommand(text: string, doc: Document): boolean {
  const area = doc.createElement('textarea');
  area.value = text;
  area.setAttribute('aria-hidden', 'true');
  Object.assign(area.style, { position: 'fixed', top: '0', left: '0', width: '1px', height: '1px', opacity: '0', fontSize: '16px' });
  // Inside the open modal dialog, when the press came from one: the rest of the page is inert then.
  (doc.activeElement?.closest('dialog[open]') ?? doc.body).appendChild(area);
  try {
    area.select();
    area.setSelectionRange(0, text.length);
    return typeof doc.execCommand === 'function' && doc.execCommand('copy');
  } catch {
    return false;
  } finally {
    area.remove();
  }
}

function selectAll(target: HTMLElement | null | undefined): boolean {
  if (!target) return false;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    target.focus();
    target.select();
    return true;
  }
  const sel = target.ownerDocument.defaultView?.getSelection();
  if (!sel) return false;
  const range = target.ownerDocument.createRange();
  range.selectNodeContents(target);
  sel.removeAllRanges();
  sel.addRange(range);
  return true;
}

/**
 * Copy `text`, starting inside the current user gesture: the async clipboard API where it exists
 * (secure contexts), else `execCommand('copy')`; when both fail, select `selectTarget` so the
 * device's own Copy finishes it.
 */
export function copyText(
  text: string,
  selectTarget?: HTMLElement | (() => HTMLElement | null | undefined) | null,
  doc: Document = document,
): Promise<CopyOutcome> {
  const byHand = (): CopyOutcome => {
    if (copyByCommand(text, doc)) return 'copied';
    const target = typeof selectTarget === 'function' ? selectTarget() : selectTarget;
    return selectAll(target) ? 'selected' : 'failed';
  };
  const nav = doc.defaultView?.navigator;
  if (nav?.clipboard?.writeText && doc.defaultView?.isSecureContext !== false) {
    // Called synchronously, so the write starts inside the tap.
    return nav.clipboard.writeText(text).then(() => 'copied' as const, byHand);
  }
  return Promise.resolve(byHand());
}
