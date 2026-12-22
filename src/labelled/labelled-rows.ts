/**
 * Labelled rows: the controller that turns a list into one a person can triage.
 *
 * `createLabelledRows(options)` puts the DOM over `@zodal/ui/logic`'s headless controller (who
 * holds which labels, changes to one item or many, saving, undo). It keeps the view showing and
 * hands the host the pieces to draw: `wrapRow` (a swipe row with a visible menu button), `filter` (the view
 * chips with counts), `chips` (an item's labels), `openMenu` (the row's sheet) and `bindKeys`
 * (keys while the list has focus). The host keeps drawing its own rows and decides when to redraw
 * (`onChange`); the controller never owns the list's DOM.
 *
 * Seams, each one argument: `scheme` (the families and names), `save` (where labels are stored),
 * `offerUndo` (the undo toast; wire `undo-toast`'s `offerUndo`), `announce` (the live region),
 * `icons`, `messages`, `settings` (the gesture's numbers) and `keys`.
 *
 * The accessibility contract it keeps: every action a swipe reaches is in the row's menu; the
 * revealed buttons are inert until the row is open; single-letter keys act only on a key event
 * from inside the list (WCAG 2.1.4); every change is announced once in a polite live region and
 * can be undone.
 */

import {
  MAIN_VIEW,
  createLabelController,
  describeLabel,
  familyOf,
  labelStatusText,
  labelViews,
  swipeActions,
  type LabelAction,
  type LabelChange,
  type LabelChangeOptions,
  type LabelController,
  type LabelScheme,
  type LabelVia,
  type LabelView,
  type LabelViewNames,
  type LabelledChange,
  type SwipeSettings,
  type SwipeSide,
  type UndoOffer,
} from '@zodal/ui/logic';
import { el } from '../dom.js';
import { openLabelSheet, type LabelSheetHandle, type RowAction, type RowActionHandle } from './label-sheet.js';
import { DEFAULT_LABELLED_MESSAGES, fillMessage, type LabelledMessages } from './messages.js';
import { installLabelledStyles } from './styles.js';
import { closeOpenSwipeRow, createSwipeRow } from './swipe-row.js';

export type { LabelVia, LabelledChange, UndoOffer };

/** The keys that act on the focused row. Set one to `null` to switch it off. */
export interface LabelledKeys {
  /** Toggle the trailing family (archive). */
  trailing: string | null;
  /** Toggle the leading family (save). */
  leading: string | null;
  /** Open the row's menu. */
  menu: string | null;
  /** Undo the last change. */
  undo: string | null;
}

export const DEFAULT_LABELLED_KEYS: LabelledKeys = Object.freeze({ trailing: 'e', leading: 's', menu: 'l', undo: 'z' });

/** How long the live region is left empty before a sentence is put in, so the same sentence is said twice. */
const ANNOUNCE_DELAY_MS = 30;

export interface LabelledRowsOptions {
  /** The families and names. Default: `TRIAGE_LABEL_SCHEME` (Archive, Saved, Copied). */
  scheme?: LabelScheme;
  /** Each item's labels to start with. */
  labels?: Record<string, readonly string[]>;
  /** Store an item's labels. A rejected promise takes the change back and says so. */
  save?: (id: string, labels: string[], change: LabelChange) => void | Promise<void>;
  /** Show an undo toast. Default: none; the undo key still works. Its `undo` takes back that change, whatever came after. */
  offerUndo?: (offer: UndoOffer) => void;
  /** Announce a sentence to assistive tech. Default: a polite live region added to the page. */
  announce?: (message: string) => void;
  /** Called after every change, to one item or to several: redraw the list. */
  onChange?: (changed: LabelledChange) => void;
  /** Called when the view changes: redraw the list. */
  onViewChange?: (viewId: string) => void;
  /** The view to start on. Default: `main`. */
  view?: string;
  /** The names of the two views that are not labels, e.g. `{ main: 'Inbox' }`. */
  viewNames?: LabelViewNames;
  /** The host's own actions for an item's menu (copy, open, delete for good). */
  rowActions?: (id: string) => RowAction[];
  /** Run one of them. `handle` shows a result in the pressed row (`setText`) and closes the menu. */
  onRowAction?: (id: string, action: RowAction, handle: RowActionHandle) => void;
  icons?: (name: string) => Node | string | undefined;
  messages?: Partial<LabelledMessages>;
  /** The gesture's numbers. */
  settings?: Partial<SwipeSettings>;
  /** Let a mouse drag swipe. Default false. */
  mouse?: boolean;
  /** Specific labels shown beside each side's main button. Default 1. */
  quick?: number;
  keys?: Partial<LabelledKeys>;
  /** How many changes the undo key can take back. Default: the controller's. */
  undoDepth?: number;
}

export interface WrapRowOptions {
  /** The row's title: names its menu button and heads its sheet. Say what the item is, so two rows never share one. */
  title: string;
  /** One quieter line under the title in the sheet (where the item comes from). */
  subtitle?: string;
  /** Append the menu button to the row. Default true; pass false and place `moreButton` yourself. */
  more?: boolean;
}

/** A view held by the host (its address bar, its store) in place of the rows' own. */
export interface FilterOptions {
  /** The view showing. Default: `view()`. */
  view?: string;
  /** What a press on a view's chip does. Default: `setView()`; with `view` given, `onViewChange` hears every press. */
  onSelect?: (viewId: string) => void;
}

export interface LabelledRows {
  scheme: LabelScheme;
  /** The headless half, for a host that wants it bare. */
  controller: LabelController;
  labelsOf(id: string): string[];
  /** Replace an item's labels without announcing, saving or offering undo (fresh data arrived). */
  setLabels(id: string, labels: readonly string[]): void;
  /** Put a label on one item or several (a family label replaces what an item held in its slot): one change, one undo. */
  apply(ids: string | readonly string[], labelId: string, options?: LabelVia | LabelChangeOptions): LabelledChange | null;
  /** Take a label off one item or several. */
  remove(ids: string | readonly string[], labelId: string, options?: LabelVia | LabelChangeOptions): LabelledChange | null;
  /** Apply the label, or take it off when the item holds it. */
  toggle(ids: string | readonly string[], labelId: string, options?: LabelVia | LabelChangeOptions): LabelledChange | null;
  /** Take back the newest change not yet taken back. False when there is none. */
  undo(): boolean;
  view(): string;
  setView(viewId: string): void;
  /** Is the item in the view showing? For a view the host holds, `controller.inView(id, view)`. */
  isVisible(id: string): boolean;
  /** How many of these items each view holds. */
  counts(ids: readonly string[]): Record<string, number>;
  /** The views to offer for these items: main, the families and labels in use, all. */
  views(ids: readonly string[]): LabelView[];
  /** Every label id held by any item. */
  inUse(): string[];
  /** Wrap a row's content in a swipe row with a menu button. */
  wrapRow(id: string, content: HTMLElement, options: WrapRowOptions): HTMLElement;
  /** The row's menu button, for a host that places it itself. */
  moreButton(id: string, options: WrapRowOptions): HTMLButtonElement;
  /** Open the row's menu. */
  openMenu(id: string, options: { title: string; subtitle?: string; family?: string; anchor?: HTMLElement }): LabelSheetHandle;
  /** The item's labels as chips, or null when it has none. */
  chips(id: string): HTMLElement | null;
  /** The view chips with counts, for these items. */
  filter(ids: readonly string[], options?: FilterOptions): HTMLElement;
  /**
   * Act on single-letter keys while the list has focus. `idOf` maps the event's target to an
   * item id (or null). Returns a function that removes the listener.
   */
  bindKeys(list: HTMLElement, idOf: (target: Element) => string | null, rowOf?: (id: string) => string | WrapRowOptions): () => void;
  /**
   * Close the open row and, unless `{ sheet: false }`, the open menu. Call it before redrawing the
   * list; pass `{ sheet: false }` when the redraw comes from an action that keeps its menu open.
   */
  closeAll(options?: { sheet?: boolean }): void;
}

const regions = new WeakMap<Document, HTMLElement>();

/** Say `message` in a polite live region of `doc` (one per document, visually hidden). */
export function announcePolitely(message: string, doc: Document = document): void {
  let region = regions.get(doc);
  if (!region || !region.isConnected) {
    region = el('div', { role: 'status', 'aria-live': 'polite', 'data-zodal-status': '' });
    Object.assign(region.style, { position: 'absolute', width: '1px', height: '1px', margin: '-1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' });
    doc.body.appendChild(region);
    regions.set(doc, region);
  }
  const target = region;
  target.textContent = '';
  setTimeout(() => { target.textContent = message; }, ANNOUNCE_DELAY_MS);
}

export function createLabelledRows(options: LabelledRowsOptions = {}): LabelledRows {
  const messages = { ...DEFAULT_LABELLED_MESSAGES, ...(options.messages ?? {}) };
  const keys = { ...DEFAULT_LABELLED_KEYS, ...(options.keys ?? {}) };
  const controller = createLabelController({
    scheme: options.scheme,
    labels: options.labels,
    save: options.save,
    offerUndo: options.offerUndo,
    announce: options.announce ?? ((message) => { if (typeof document !== 'undefined') announcePolitely(message); }),
    onChange: options.onChange,
    undoDepth: options.undoDepth,
    messages: {
      undone: messages.undone,
      nothingToUndo: messages.nothingToUndo,
      saveFailed: messages.saveFailed,
      removed: (name) => fillMessage(messages.removed, { name }),
      many: (count, text) => fillMessage(messages.many, { count: String(count), text }),
    },
  });
  const scheme = controller.scheme;
  const labelsOf = controller.labelsOf;
  let view = options.view ?? MAIN_VIEW;
  let sheet: LabelSheetHandle | null = null;

  function act(id: string, action: LabelAction, via: LabelVia, row: WrapRowOptions, anchor?: HTMLElement): void {
    if (action.kind === 'more') {
      api.openMenu(id, { title: row.title, subtitle: row.subtitle, family: action.family, anchor });
      return;
    }
    controller.run(id, action, via);
  }

  function sideActions(id: string, side: SwipeSide) {
    return swipeActions(scheme, labelsOf(id), side, { quick: options.quick, moreName: messages.more, removeName: messages.remove }).map((action) => ({
      id: action.id,
      name: action.name,
      icon: action.icon,
      kind: action.kind,
      primary: action.primary,
      action,
    }));
  }

  const api: LabelledRows = {
    scheme,
    controller,
    labelsOf,
    setLabels: controller.setLabels,
    apply: controller.apply,
    remove: controller.remove,
    toggle: controller.toggle,
    undo: controller.undo,
    view: () => view,
    setView(viewId) {
      if (viewId === view) return;
      view = viewId;
      options.onViewChange?.(view);
    },
    isVisible: (id) => controller.inView(id, view),
    counts: (ids) => controller.counts(ids, api.views(ids).map((v) => v.id)),
    views(ids) {
      const extra: string[] = [];
      for (const id of ids) {
        for (const label of labelsOf(id)) {
          if (!familyOf(scheme, label) && !extra.includes(label)) extra.push(label);
        }
      }
      return labelViews(scheme, options.viewNames, extra);
    },
    inUse: controller.inUse,
    wrapRow(id, content, rowOptions) {
      const more = rowOptions.more === false ? null : api.moreButton(id, rowOptions);
      const inner = more ? el('div', { class: 'zodal-labelled-row' }, content, more) : content;
      if (more) Object.assign(inner.style, { display: 'flex', flex: '1 1 auto', minWidth: '0', alignItems: 'stretch' });
      if (more) Object.assign(content.style, { flex: '1 1 auto', minWidth: '0' });
      const lookup = new Map<string, LabelAction>();
      const make = (side: SwipeSide) => sideActions(id, side).map((entry) => {
        lookup.set(`${side}:${entry.id}`, entry.action);
        return { id: entry.id, name: entry.name, icon: entry.icon, kind: entry.kind, primary: entry.primary };
      });
      // The row holds its own listeners and nothing here holds the row: a redrawn list's old rows are collected.
      const row = createSwipeRow(inner, {
        leading: make('leading'),
        trailing: make('trailing'),
        settings: options.settings,
        mouse: options.mouse,
        icons: options.icons,
        onAction: (pressed, via, side) => {
          const action = lookup.get(`${side}:${pressed.id}`);
          if (action) act(id, action, via, rowOptions, more ?? undefined);
        },
      });
      row.element.setAttribute('data-labelled-id', id);
      return row.element;
    },
    moreButton(id, rowOptions) {
      if (typeof document !== 'undefined') installLabelledStyles(document);
      const icon = options.icons?.('ellipsis');
      return el('button', {
        type: 'button',
        class: 'zodal-row-more',
        'aria-haspopup': 'dialog',
        'aria-label': fillMessage(messages.actionsFor, { title: rowOptions.title }),
        onClick: (e: Event) => {
          e.stopPropagation();
          api.openMenu(id, { title: rowOptions.title, subtitle: rowOptions.subtitle, anchor: e.currentTarget as HTMLElement });
        },
      }, icon ?? '⋯') as HTMLButtonElement;
    },
    openMenu(id, menu) {
      sheet?.close();
      const opened = openLabelSheet({
        scheme,
        labels: labelsOf(id),
        inUse: api.inUse(),
        title: menu.title,
        subtitle: menu.subtitle,
        anchor: menu.anchor,
        focusFamily: menu.family,
        actions: options.rowActions?.(id) ?? [],
        icons: options.icons,
        messages: options.messages,
        onToggle: (labelId) => { api.toggle(id, labelId, 'menu'); },
        onAction: (action, handle) => options.onRowAction?.(id, action, handle),
        onClose: () => { if (sheet === opened) sheet = null; },
      });
      sheet = opened;
      return opened;
    },
    chips(id) {
      const labels = labelsOf(id);
      if (labels.length === 0) return null;
      return el('span', { class: 'zodal-label-chips' }, ...labels.map((label) => {
        const def = describeLabel(scheme, label);
        const family = familyOf(scheme, label);
        const icon = (def.icon ?? family?.icon) !== undefined ? options.icons?.((def.icon ?? family?.icon)!) : undefined;
        // The same words a toast uses: "Archived", "Archived · Done", "Copied".
        return el('span', { class: 'zodal-label-chip', 'data-label': label, 'data-family': family?.id }, icon ?? null, labelStatusText(scheme, label));
      }));
    },
    filter(ids, filtering = {}) {
      if (typeof document !== 'undefined') installLabelledStyles(document);
      const current = filtering.view ?? view;
      // A host's own view can differ from ours, so a press must reach it even when ours does not change.
      const select = filtering.onSelect ?? (filtering.view === undefined ? api.setView : (viewId: string) => {
        view = viewId;
        options.onViewChange?.(viewId);
      });
      const counts = api.counts(ids);
      const shown = api.views(ids).filter((v) => v.kind === 'main' || v.kind === 'all' || v.id === current || (counts[v.id] ?? 0) > 0);
      return el('div', { class: 'zodal-label-filter', role: 'group', 'aria-label': messages.show },
        ...shown.map((v) => {
          const icon = v.icon !== undefined ? options.icons?.(v.icon) : undefined;
          return el('button', {
            type: 'button',
            class: 'zodal-filter-chip',
            'data-view': v.id,
            'aria-pressed': String(v.id === current),
            onClick: () => select(v.id),
          }, icon ?? null, v.name, el('span', { class: 'zodal-filter-count' }, String(counts[v.id] ?? 0)));
        }),
      );
    },
    bindKeys(list, idOf, rowOf) {
      const onKey = (e: KeyboardEvent) => {
        // A bare letter only: not with a modifier (Shift included), not held down, not while composing text.
        if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat || e.isComposing) return;
        if (typeof e.key !== 'string') return;
        const target = e.target as Element;
        if (target.closest?.('textarea, select, [contenteditable], dialog')) return;
        // A tick box or a radio takes no letters, so the keys still act from one; a text field keeps them.
        if (target.closest?.('input') && !target.matches?.('input[type="checkbox"], input[type="radio"]')) return;
        const key = e.key.toLowerCase();
        if (key === keys.undo) {
          e.preventDefault();
          api.undo();
          return;
        }
        const id = idOf(target);
        if (id === null) return;
        const sideOfKey: SwipeSide | null = key === keys.trailing ? 'trailing' : key === keys.leading ? 'leading' : null;
        if (sideOfKey) {
          const family = scheme.families.find((f) => f.side === sideOfKey);
          if (!family) return;
          e.preventDefault();
          api.toggle(id, family.id, 'key');
        } else if (key === keys.menu) {
          e.preventDefault();
          const row = rowOf?.(id) ?? id;
          const anchor = target.closest('.zodal-swipe')?.querySelector<HTMLElement>('.zodal-row-more') ?? undefined;
          api.openMenu(id, { ...(typeof row === 'string' ? { title: row } : { title: row.title, subtitle: row.subtitle }), anchor });
        }
      };
      list.addEventListener('keydown', onKey);
      return () => list.removeEventListener('keydown', onKey);
    },
    closeAll(closing = {}) {
      if (closing.sheet !== false) sheet?.close();
      if (typeof document !== 'undefined') closeOpenSwipeRow(document);
    },
  };
  return api;
}

