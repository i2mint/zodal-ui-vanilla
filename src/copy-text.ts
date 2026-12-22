/**
 * Putting text on the clipboard, with no Zod behind it, so the one-file build can copy too
 * (`copy.ts` draws the control; `labelled/copy-action.ts` answers a row menu's action).
 */

/** How long "Copied" stays. A test holds it to `FEEDBACK_MS.flow + 600`: `@zodal/ui/logic` does not export the numbers in the releases this package accepts. */
export const COPIED_MS = 1600;

/** How a copy ended. */
export type CopyOutcome = 'copied' | 'selected' | 'failed';

/**
 * Where the textarea goes (a modal dialog makes the rest of the page inert): beside the element
 * pressed, else in the dialog with the focus or an open one, else in the body.
 */
function copyHost(doc: Document, near: Element | null | undefined): Node {
  if (near?.isConnected && near.parentNode) return near.parentNode;
  const open = doc.querySelectorAll('dialog[open]');
  return doc.activeElement?.closest('dialog[open]') ?? open[open.length - 1] ?? doc.body;
}

/** The element with the focus, followed into shadow roots. */
function focusedIn(doc: Document): HTMLElement | null {
  let at = doc.activeElement;
  while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
  return at as HTMLElement | null;
}

/**
 * The legacy copy path: a hidden, editable 16px textarea (iOS selects nothing in a read-only one).
 * `false` when the textarea could not take the focus: the command then reports success and copies nothing.
 */
function copyByCommand(text: string, doc: Document, near?: Element | null): boolean {
  const before = focusedIn(doc);
  const area = doc.createElement('textarea');
  area.value = text;
  area.setAttribute('aria-hidden', 'true');
  Object.assign(area.style, { position: 'fixed', top: '0', left: '0', width: '1px', height: '1px', opacity: '0', fontSize: '16px' });
  copyHost(doc, near).appendChild(area);
  try {
    area.focus({ preventScroll: true });
    if ((area.getRootNode() as Document | ShadowRoot).activeElement !== area) return false;
    area.select();
    area.setSelectionRange(0, text.length);
    return typeof doc.execCommand === 'function' && doc.execCommand('copy');
  } catch {
    return false;
  } finally {
    area.remove();
    before?.focus?.({ preventScroll: true });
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
 * device's own Copy finishes it. `near` is the element pressed, when it may not have the focus
 * (Safari): in a dialog, the fallback has to happen inside it.
 */
export function copyText(
  text: string,
  selectTarget?: HTMLElement | (() => HTMLElement | null | undefined) | null,
  doc: Document = document,
  near?: Element | null,
): Promise<CopyOutcome> {
  const byHand = (): CopyOutcome => {
    if (copyByCommand(text, doc, near)) return 'copied';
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
