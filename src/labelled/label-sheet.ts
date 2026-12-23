/**
 * The row's menu: every action a swipe reaches, and the ones it does not, with no gesture.
 *
 * `openLabelSheet(options)` opens a modal `<dialog>`: a sheet from the bottom on a phone; on a
 * wide window a panel under the control that opened it (`anchor`), so it does not cover the row
 * it acts on, or a centred one when there is no anchor. It lists the host's own actions (copy,
 * open), then each label family (its general label, its specific labels, the ones people typed),
 * then the free labels, then one "New label…" row that becomes a field when pressed, and last,
 * after a divider, the host's actions placed at the end (delete for good). One press makes one
 * change and closes the sheet. Being a modal
 * dialog it traps focus, closes on Escape, and returns focus to what opened it; Up and Down
 * move between its items.
 *
 * This is the path WCAG 2.5.1 and 2.5.7 require beside the swipe.
 */

import {
  MAX_LABEL_LENGTH,
  familyOptions,
  freeLabelOptions,
  hasLabel,
  labelInFamily,
  resolveCustomLabel,
  type LabelDef,
  type LabelFamily,
  type LabelScheme,
} from '@zodal/ui/logic';
import { el, uniqueId } from '../dom.js';
import { DEFAULT_LABELLED_MESSAGES, type LabelledMessages } from './messages.js';
import { SHEET_WIDE_PX, installLabelledStyles } from './styles.js';

/** An action of the host's own in the row menu (copy the text, open the item, delete for good). */
export interface RowAction {
  id: string;
  name: string;
  icon?: string;
  /** One line under the name. */
  hint?: string;
  /** `destructive` is drawn in the destructive colour and never as an icon alone. */
  variant?: 'default' | 'destructive';
  /** Keep the sheet open after running: the action shows its result in its own row (`handle.setText`). */
  keepOpen?: boolean;
  /** `end` puts the action last, alone after a divider: the place of one that cannot be taken lightly. */
  placement?: 'start' | 'end';
}

/** What a host's action is handed, to show its result where it was pressed. */
export interface RowActionHandle {
  /** Replace the pressed row's text ("Copied"). */
  setText(text: string): void;
  /** Close the menu (for a `keepOpen` action, when it is done). */
  close(): void;
  /** Close the menu after `ms`, unless the person does something else in it meanwhile. */
  closeAfter(ms: number): void;
  /**
   * Say that the words last set are a passing answer ("Copied"): the row gets its own back once the
   * menu is used again. Without it they stay ("Pinned").
   */
  restoreOnUse?(): void;
  /** The row pressed. */
  element: HTMLElement;
}

export interface LabelSheetOptions {
  scheme: LabelScheme;
  /** The item's labels now. */
  labels: readonly string[];
  /** Every label id in use on the list, so labels people typed are offered again. */
  inUse?: Iterable<string>;
  /** The row's title, shown at the top and used to name the dialog. */
  title: string;
  /** One quieter line under the title (where the item comes from). */
  subtitle?: string;
  /** The control that opened the menu. On a wide window the panel opens under it. */
  anchor?: HTMLElement;
  /** Put the keyboard focus on this family's first label (the swipe's "More" asks for it). */
  focusFamily?: string;
  /** The host's own actions, listed first. */
  actions?: RowAction[];
  /** Toggle a label: the family's general label, a specific one, or a free one. */
  onToggle: (labelId: string) => void;
  onAction?: (action: RowAction, handle: RowActionHandle) => void;
  onClose?: () => void;
  icons?: (name: string) => Node | string | undefined;
  messages?: Partial<LabelledMessages>;
  /** Where to mount the dialog. Default: the document's body. */
  container?: HTMLElement;
}

const WIDE = `(min-width: ${SHEET_WIDE_PX}px)`;
/** The room kept between an anchored panel and the window's edges. */
const ANCHOR_EDGE_PX = 8;

export interface LabelSheetHandle {
  element: HTMLDialogElement;
  close(): void;
}

export function openLabelSheet(options: LabelSheetOptions): LabelSheetHandle {
  const doc = options.container?.ownerDocument ?? document;
  installLabelledStyles(doc);
  const view = doc.defaultView;
  const messages = { ...DEFAULT_LABELLED_MESSAGES, ...(options.messages ?? {}) };
  const { scheme, labels } = options;
  const inUse = [...(options.inUse ?? [])];
  const titleId = uniqueId('zodal-sheet-title');
  let closed = false;
  let closing: ReturnType<typeof setTimeout> | undefined;
  /** Presses and keys in the menu so far. */
  let used = 0;
  const keepOpen = () => {
    used += 1;
    clearTimeout(closing);
  };
  /** Rows showing a passing answer ("Copied"): what puts each one's words back. */
  const answered = new Set<() => void>();
  // On a click or a key, never on `pointerdown`: a row that changes height under the finger moves
  // the ones below, and another item is run.
  const putBack = () => {
    for (const restore of answered) restore();
    answered.clear();
  };
  // What a row that stays open says ("Copied"), for a screen reader: outside the buttons, whose insides are not announced.
  const status = el('div', { role: 'status', 'data-zodal-status': '' });
  Object.assign(status.style, { position: 'absolute', width: '1px', height: '1px', margin: '-1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' });

  const icon = (name: string | undefined): Node | null => {
    const node = name !== undefined ? options.icons?.(name) : undefined;
    return el('span', { class: 'zodal-sheet-icon', 'aria-hidden': 'true' }, node ?? null);
  };

  function close(): void {
    if (closed) return;
    closed = true;
    keepOpen();
    view?.removeEventListener('resize', place);
    view?.removeEventListener('pagehide', close);
    doc.removeEventListener('scroll', place, true);
    if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    dialog.remove();
    options.onClose?.();
  }

  function pick(labelId: string): void {
    close();
    options.onToggle(labelId);
  }

  function labelItem(def: LabelDef, pressed: boolean, name = def.name): HTMLElement {
    return el('button', {
      type: 'button',
      class: 'zodal-sheet-item',
      'data-label': def.id,
      'aria-pressed': String(pressed),
      onClick: () => pick(def.id),
    },
      icon(def.icon),
      el('span', { class: 'zodal-sheet-text' }, name, def.description ? el('span', { class: 'zodal-sheet-hint' }, def.description) : null),
      pressed ? el('span', { class: 'zodal-sheet-check', 'aria-hidden': 'true' }, options.icons?.('check') ?? '✓') : null,
    );
  }

  /** Where a typed label may go: among the free labels, or into a family that takes its own. */
  const groups: Array<{ id: string; name: string }> = [
    ...(scheme.allowCustom === false ? [] : [{ id: '', name: messages.labels }]),
    ...scheme.families.filter((f) => f.allowCustom !== false).map((f) => ({ id: f.id, name: f.name })),
  ];

  /**
   * One row, "New label…", that becomes the field when pressed: a field per family took a third of
   * the sheet for something done once in a while. The group it goes to is a choice beside the field,
   * set to the family the menu was opened for.
   */
  function newLabelSection(): HTMLElement | null {
    if (groups.length === 0) return null;
    const section = el('div', { class: 'zodal-sheet-section', 'data-section': 'new' });
    const open = el('button', { type: 'button', class: 'zodal-sheet-item', 'data-new': '', 'aria-expanded': 'false', onClick: () => showField() },
      icon('plus'), el('span', { class: 'zodal-sheet-text' }, `${messages.newLabel}…`));
    section.append(open);

    function showField(): void {
      const errorId = uniqueId('zodal-sheet-error');
      const error = el('p', { class: 'zodal-sheet-error', id: errorId, role: 'alert' });
      const input = el('input', {
        type: 'text',
        placeholder: messages.newLabel,
        'aria-label': messages.newLabel,
        'aria-describedby': errorId,
        autocomplete: 'off',
        autocapitalize: 'off',
        enterkeyhint: 'done',
        maxlength: String(MAX_LABEL_LENGTH),
      }) as HTMLInputElement;
      const wanted = groups.some((g) => g.id === options.focusFamily) ? options.focusFamily! : groups[0]!.id;
      const group = groups.length < 2 ? null : el('select', { 'aria-label': messages.labelGroup },
        ...groups.map((g) => el('option', { value: g.id, ...(g.id === wanted ? { selected: '' } : {}) }, g.name))) as HTMLSelectElement;
      const submit = (e: Event) => {
        e.preventDefault();
        const familyId = (group ? group.value : wanted) || undefined;
        const result = resolveCustomLabel(scheme, input.value, familyId);
        // A typed label is put on, never taken off: typing the name of one the item holds changes nothing.
        if (result.ok) return hasLabel(labels, result.id) ? close() : pick(result.id);
        error.textContent = {
          empty: messages.labelEmpty,
          tooLong: messages.labelTooLong,
          reserved: messages.labelReserved,
          notAllowed: messages.labelNotAllowed,
        }[result.reason];
        input.focus();
      };
      open.replaceWith(el('form', { class: 'zodal-sheet-new-form', novalidate: '', onSubmit: submit },
        el('div', { class: 'zodal-sheet-new' }, input, group, el('button', { type: 'submit' }, messages.add)),
        error,
      ));
      input.focus();
      place();
    }
    return section;
  }

  function familySection(family: LabelFamily): HTMLElement {
    const held = labelInFamily(labels, family.id);
    const general: LabelDef = held === undefined
      ? { ...family, name: family.verb ?? family.name }
      : { ...family, name: family.undoVerb ?? family.name, icon: family.undoIcon ?? family.icon, description: undefined };
    return el('fieldset', { class: 'zodal-sheet-section', 'data-family': family.id },
      el('legend', { class: 'zodal-sheet-legend' }, family.name),
      labelItem(general, false),
      ...familyOptions(scheme, family.id, inUse).map((def) => labelItem(def, held === def.id)),
    );
  }

  function freeSection(): HTMLElement | null {
    const free = freeLabelOptions(scheme, [...inUse, ...labels]);
    if (free.length === 0) return null;
    return el('fieldset', { class: 'zodal-sheet-section', 'data-family': '' },
      el('legend', { class: 'zodal-sheet-legend' }, messages.labels),
      ...free.map((def) => labelItem(def, hasLabel(labels, def.id))),
    );
  }

  function actionItem(action: RowAction): HTMLElement {
    const text = el('span', { class: 'zodal-sheet-text' }, action.name, action.hint ? el('span', { class: 'zodal-sheet-hint' }, action.hint) : null);
    const words = Array.from(text.childNodes);
    const restore = () => text.replaceChildren(...words);
    const button: HTMLButtonElement = el('button', {
      type: 'button',
      class: 'zodal-sheet-item',
      'data-action': action.id,
      'data-variant': action.variant,
      onClick: () => {
        if (!action.keepOpen) close();
        const pressedAt = used;
        options.onAction?.(action, {
          element: button,
          setText: (said) => {
            text.textContent = said;
            status.textContent = '';
            status.textContent = said;
          },
          close,
          restoreOnUse: () => void answered.add(restore),
          closeAfter: (ms) => {
            // Used since the press (a slow clipboard): leave the menu open.
            if (used !== pressedAt) return;
            clearTimeout(closing);
            closing = setTimeout(close, ms);
          },
        });
      },
    }, icon(action.icon), text) as HTMLButtonElement;
    return button;
  }

  function actionSection(): HTMLElement | null {
    const actions = (options.actions ?? []).filter((a) => a.placement !== 'end');
    if (actions.length === 0) return null;
    return el('fieldset', { class: 'zodal-sheet-section', 'data-section': 'actions' },
      el('legend', { class: 'zodal-sheet-legend' }, messages.actions),
      ...actions.map(actionItem),
    );
  }

  function endSection(): HTMLElement | null {
    const actions = (options.actions ?? []).filter((a) => a.placement === 'end');
    if (actions.length === 0) return null;
    return el('div', { class: 'zodal-sheet-section', 'data-section': 'end' }, ...actions.map(actionItem));
  }

  /**
   * On a wide window with an anchor, sit under it (or over it when there is more room there),
   * its right edge on the anchor's, never taller than the room: the row acted on stays in sight.
   */
  function place(): void {
    const anchor = options.anchor;
    if (closed || !view || !anchor) return;
    if (!anchor.isConnected || !view.matchMedia?.(WIDE).matches) {
      // Back to a sheet (the window got narrow, or the control it hung from is gone).
      dialog.removeAttribute('data-anchored');
      for (const side of ['left', 'right', 'top', 'bottom', 'max-height']) dialog.style.removeProperty(side);
      return;
    }
    const edge = ANCHOR_EDGE_PX;
    const rtl = view.getComputedStyle(dialog).direction === 'rtl';
    const at = anchor.getBoundingClientRect();
    const below = view.innerHeight - at.bottom - edge;
    const above = at.top - edge;
    dialog.setAttribute('data-anchored', '');
    dialog.style.maxHeight = '';
    const under = dialog.offsetHeight <= below || below >= above;
    dialog.style.maxHeight = `${Math.max(under ? below : above, 0)}px`;
    const width = dialog.offsetWidth;
    const height = dialog.offsetHeight;
    // Its end edge on the anchor's end edge: the right in left-to-right text, the left in right-to-left.
    const wanted = rtl ? at.left : at.right - width;
    dialog.style.left = `${Math.min(Math.max(wanted, edge), Math.max(view.innerWidth - width - edge, edge))}px`;
    dialog.style.right = 'auto'; // or a right-to-left page keeps the dialog's own right: 0 and ignores left
    dialog.style.bottom = 'auto';
    dialog.style.top = `${under ? at.bottom : Math.max(at.top - height, edge)}px`;
  }

  const dialog = el('dialog', { class: 'zodal-sheet', 'aria-labelledby': titleId },
    el('div', { class: 'zodal-sheet-head' },
      el('div', { class: 'zodal-sheet-heading' },
        el('h2', { class: 'zodal-sheet-title', id: titleId }, options.title),
        options.subtitle ? el('p', { class: 'zodal-sheet-subtitle' }, options.subtitle) : null,
      ),
      el('button', { type: 'button', class: 'zodal-sheet-close', 'aria-label': messages.close, onClick: close }, options.icons?.('x') ?? '✕'),
    ),
    actionSection(),
    ...scheme.families.map(familySection),
    freeSection(),
    newLabelSection(),
    endSection(),
    status,
  ) as HTMLDialogElement;
  // Anything else done in the menu (a press, typing) takes back a pending close.
  for (const type of ['pointerdown', 'keydown', 'input', 'click']) dialog.addEventListener(type, keepOpen, true);
  for (const type of ['keydown', 'click']) dialog.addEventListener(type, putBack, true);

  // Escape (the dialog's own `cancel`), a press on the backdrop, and Up/Down between items.
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });
  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    if ((e.target as Element).matches?.('input, select, textarea')) return;
    const items = Array.from(dialog.querySelectorAll<HTMLElement>('.zodal-sheet-item'));
    const at = items.indexOf(doc.activeElement as HTMLElement);
    const next = items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length];
    if (next) { e.preventDefault(); next.focus(); }
  });

  (options.container ?? doc.body).appendChild(dialog);
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
  place();
  // The page can scroll or resize behind a panel, and a page put in the back-forward cache must not come back with it open.
  view?.addEventListener('resize', place);
  view?.addEventListener('pagehide', close);
  doc.addEventListener('scroll', place, true);
  const first = options.focusFamily !== undefined
    ? dialog.querySelector<HTMLElement>(`[data-family="${options.focusFamily}"] .zodal-sheet-item`)
    : dialog.querySelector<HTMLElement>('.zodal-sheet-item');
  first?.focus();

  return { element: dialog, close };
}
