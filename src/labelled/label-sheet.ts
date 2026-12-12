/**
 * The row's menu: every action a swipe reaches, and the ones it does not, with no gesture.
 *
 * `openLabelSheet(options)` opens a modal `<dialog>`: a sheet from the bottom on a phone, a
 * centred panel on a wide window. It lists the host's own actions (copy, open), then each label
 * family (its general label, its specific labels, the ones people typed, a field to type a new
 * one), then the free labels. One press makes one change and closes the sheet. Being a modal
 * dialog it traps focus, closes on Escape, and returns focus to what opened it; Up and Down
 * move between its items.
 *
 * This is the path WCAG 2.5.1 and 2.5.7 require beside the swipe.
 */

import {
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
import { DEFAULT_LABELLED_MESSAGES, fillMessage, type LabelledMessages } from './messages.js';
import { installLabelledStyles } from './styles.js';

/** An action of the host's own in the row menu (copy the text, open the item, delete for good). */
export interface RowAction {
  id: string;
  name: string;
  icon?: string;
  /** One line under the name. */
  hint?: string;
  /** `destructive` is drawn in the destructive colour and never as an icon alone. */
  variant?: 'default' | 'destructive';
  /** Keep the sheet open after running (for an action that shows its own result in place). */
  keepOpen?: boolean;
}

export interface LabelSheetOptions {
  scheme: LabelScheme;
  /** The item's labels now. */
  labels: readonly string[];
  /** Every label id in use on the list, so labels people typed are offered again. */
  inUse?: Iterable<string>;
  /** The row's title, shown at the top and used to name the dialog. */
  title: string;
  /** Put the keyboard focus on this family's first label (the swipe's "More" asks for it). */
  focusFamily?: string;
  /** The host's own actions, listed first. */
  actions?: RowAction[];
  /** Toggle a label: the family's general label, a specific one, or a free one. */
  onToggle: (labelId: string) => void;
  onAction?: (action: RowAction) => void;
  onClose?: () => void;
  icons?: (name: string) => Node | string | undefined;
  messages?: Partial<LabelledMessages>;
  /** Where to mount the dialog. Default: the document's body. */
  container?: HTMLElement;
}

export interface LabelSheetHandle {
  element: HTMLDialogElement;
  close(): void;
}

export function openLabelSheet(options: LabelSheetOptions): LabelSheetHandle {
  const doc = options.container?.ownerDocument ?? document;
  installLabelledStyles(doc);
  const messages = { ...DEFAULT_LABELLED_MESSAGES, ...(options.messages ?? {}) };
  const { scheme, labels } = options;
  const inUse = [...(options.inUse ?? [])];
  const titleId = uniqueId('zodal-sheet-title');
  let closed = false;

  const icon = (name: string | undefined): Node | null => {
    const node = name !== undefined ? options.icons?.(name) : undefined;
    return el('span', { class: 'zodal-sheet-icon', 'aria-hidden': 'true' }, node ?? null);
  };

  function close(): void {
    if (closed) return;
    closed = true;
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

  function newLabelField(placeholder: string, familyId?: string): HTMLElement {
    const errorId = uniqueId('zodal-sheet-error');
    const error = el('p', { class: 'zodal-sheet-error', id: errorId, role: 'alert' });
    const input = el('input', {
      type: 'text',
      placeholder,
      'aria-label': placeholder,
      'aria-describedby': errorId,
      autocomplete: 'off',
      autocapitalize: 'off',
      enterkeyhint: 'done',
      maxlength: '60',
    }) as HTMLInputElement;
    const submit = (e: Event) => {
      e.preventDefault();
      const result = resolveCustomLabel(scheme, input.value, familyId);
      if (result.ok) return pick(result.id);
      error.textContent = {
        empty: messages.labelEmpty,
        tooLong: messages.labelTooLong,
        reserved: messages.labelReserved,
        notAllowed: messages.labelNotAllowed,
      }[result.reason];
      input.focus();
    };
    return el('form', { class: 'zodal-sheet-new-form', novalidate: '', onSubmit: submit },
      el('div', { class: 'zodal-sheet-new' }, input, el('button', { type: 'submit' }, messages.add)),
      error,
    );
  }

  function familySection(family: LabelFamily): HTMLElement {
    const held = labelInFamily(labels, family.id);
    const general: LabelDef = held === undefined
      ? { ...family, name: family.verb ?? family.name }
      : { ...family, name: family.undoVerb ?? family.name, description: undefined };
    return el('fieldset', { class: 'zodal-sheet-section', 'data-family': family.id },
      el('legend', { class: 'zodal-sheet-legend' }, family.name),
      labelItem(general, false),
      ...familyOptions(scheme, family.id, inUse).map((def) => labelItem(def, held === def.id)),
      family.allowCustom === false ? null : newLabelField(fillMessage(messages.newIn, { family: family.name }), family.id),
    );
  }

  function freeSection(): HTMLElement | null {
    const free = freeLabelOptions(scheme, [...inUse, ...labels]);
    if (free.length === 0 && scheme.allowCustom === false) return null;
    return el('fieldset', { class: 'zodal-sheet-section', 'data-family': '' },
      el('legend', { class: 'zodal-sheet-legend' }, messages.labels),
      ...free.map((def) => labelItem(def, hasLabel(labels, def.id))),
      scheme.allowCustom === false ? null : newLabelField(messages.newLabel),
    );
  }

  function actionSection(): HTMLElement | null {
    const actions = options.actions ?? [];
    if (actions.length === 0) return null;
    return el('fieldset', { class: 'zodal-sheet-section', 'data-section': 'actions' },
      el('legend', { class: 'zodal-sheet-legend' }, messages.actions),
      ...actions.map((action) => el('button', {
        type: 'button',
        class: 'zodal-sheet-item',
        'data-action': action.id,
        'data-variant': action.variant,
        onClick: () => {
          if (!action.keepOpen) close();
          options.onAction?.(action);
        },
      }, icon(action.icon), el('span', { class: 'zodal-sheet-text' }, action.name, action.hint ? el('span', { class: 'zodal-sheet-hint' }, action.hint) : null))),
    );
  }

  const dialog = el('dialog', { class: 'zodal-sheet', 'aria-labelledby': titleId },
    el('div', { class: 'zodal-sheet-head' },
      el('h2', { class: 'zodal-sheet-title', id: titleId }, options.title),
      el('button', { type: 'button', class: 'zodal-sheet-close', 'aria-label': messages.close, onClick: close }, options.icons?.('x') ?? '✕'),
    ),
    actionSection(),
    ...scheme.families.map(familySection),
    freeSection(),
  ) as HTMLDialogElement;

  // Escape (the dialog's own `cancel`), a press on the backdrop, and Up/Down between items.
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });
  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    if ((e.target as Element).matches?.('input')) return;
    const items = Array.from(dialog.querySelectorAll<HTMLElement>('.zodal-sheet-item'));
    const at = items.indexOf(doc.activeElement as HTMLElement);
    const next = items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length];
    if (next) { e.preventDefault(); next.focus(); }
  });

  (options.container ?? doc.body).appendChild(dialog);
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
  const first = options.focusFamily !== undefined
    ? dialog.querySelector<HTMLElement>(`[data-family="${options.focusFamily}"] .zodal-sheet-item`)
    : dialog.querySelector<HTMLElement>('.zodal-sheet-item');
  first?.focus();

  return { element: dialog, close };
}
