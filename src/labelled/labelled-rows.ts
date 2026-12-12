/**
 * Labelled rows: the controller that turns a list into one a person can triage.
 *
 * `createLabelledRows(options)` holds each item's labels and the view showing, and hands the host
 * the pieces to draw: `wrapRow` (a swipe row with a visible menu button), `filter` (the view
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
  ALL_VIEW,
  MAIN_VIEW,
  TRIAGE_LABEL_SCHEME,
  countLabelViews,
  describeLabel,
  describeLabelChange,
  familyOf,
  labelStatusText,
  inLabelView,
  labelViews,
  removeLabel,
  applyLabel,
  runLabelAction,
  swipeActions,
  toggleLabel,
  type LabelAction,
  type LabelChange,
  type LabelScheme,
  type LabelView,
  type LabelViewNames,
  type SwipeSettings,
  type SwipeSide,
} from '@zodal/ui/logic';
import { el } from '../dom.js';
import { openLabelSheet, type LabelSheetHandle, type RowAction } from './label-sheet.js';
import { DEFAULT_LABELLED_MESSAGES, fillMessage, type LabelledMessages } from './messages.js';
import { installLabelledStyles } from './styles.js';
import { createSwipeRow, type SwipeRowHandle } from './swipe-row.js';

/** How a change was asked for. */
export type LabelVia = 'full-swipe' | 'button' | 'menu' | 'key' | 'undo' | 'api';

/** What the host is told after a change. */
export interface LabelledChange {
  id: string;
  change: LabelChange;
  via: LabelVia;
  /** The sentence that was announced ("Archived"). */
  message: string;
}

/** What an undo toast needs. `undo-toast`'s `offerUndo` takes the same two fields. */
export interface UndoOffer {
  message: string;
  undo: () => void;
}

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

export interface LabelledRowsOptions {
  /** The families and names. Default: `TRIAGE_LABEL_SCHEME` (Archive, Saved, Copied). */
  scheme?: LabelScheme;
  /** Each item's labels to start with. */
  labels?: Record<string, readonly string[]>;
  /** Store an item's labels. A rejected promise takes the change back and says so. */
  save?: (id: string, labels: string[], change: LabelChange) => void | Promise<void>;
  /** Show an undo toast. Default: none; the undo key still works. */
  offerUndo?: (offer: UndoOffer) => void;
  /** Announce a sentence to assistive tech. Default: a polite live region added to the page. */
  announce?: (message: string) => void;
  /** Called after every change: redraw the list. */
  onChange?: (changed: LabelledChange) => void;
  /** Called when the view changes: redraw the list. */
  onViewChange?: (viewId: string) => void;
  /** The view to start on. Default: `main`. */
  view?: string;
  /** The names of the two views that are not labels, e.g. `{ main: 'Inbox' }`. */
  viewNames?: LabelViewNames;
  /** The host's own actions for an item's menu (copy, open, delete for good). */
  rowActions?: (id: string) => RowAction[];
  /** Run one of them. */
  onRowAction?: (id: string, action: RowAction) => void;
  icons?: (name: string) => Node | string | undefined;
  messages?: Partial<LabelledMessages>;
  /** The gesture's numbers. */
  settings?: Partial<SwipeSettings>;
  /** Let a mouse drag swipe. Default false. */
  mouse?: boolean;
  /** Specific labels shown beside each side's main button. Default 1. */
  quick?: number;
  keys?: Partial<LabelledKeys>;
}

export interface WrapRowOptions {
  /** The row's title: names its menu button and heads its sheet. Say what the item is, so two rows never share one. */
  title: string;
  /** One quieter line under the title in the sheet (where the item comes from). */
  subtitle?: string;
  /** Append the menu button to the row. Default true; pass false and place `moreButton` yourself. */
  more?: boolean;
}

export interface LabelledRows {
  scheme: LabelScheme;
  labelsOf(id: string): string[];
  /** Replace an item's labels without announcing, saving or offering undo (fresh data arrived). */
  setLabels(id: string, labels: readonly string[]): void;
  /** Put a label on an item (a family label replaces what the item held in its slot). */
  apply(id: string, labelId: string, via?: LabelVia): LabelledChange | null;
  /** Take a label off an item. */
  remove(id: string, labelId: string, via?: LabelVia): LabelledChange | null;
  /** Apply the label, or take it off when the item holds it. */
  toggle(id: string, labelId: string, via?: LabelVia): LabelledChange | null;
  /** Undo the last change. False when there is none. */
  undo(): boolean;
  view(): string;
  setView(viewId: string): void;
  /** Is the item in the view showing? */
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
  filter(ids: readonly string[]): HTMLElement;
  /**
   * Act on single-letter keys while the list has focus. `idOf` maps the event's target to an
   * item id (or null). Returns a function that removes the listener.
   */
  bindKeys(list: HTMLElement, idOf: (target: Element) => string | null, rowOf?: (id: string) => string | WrapRowOptions): () => void;
  /** Close any open row and menu (before the host redraws). */
  closeAll(): void;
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
  setTimeout(() => { target.textContent = message; }, 30);
}

export function createLabelledRows(options: LabelledRowsOptions = {}): LabelledRows {
  const scheme = options.scheme ?? TRIAGE_LABEL_SCHEME;
  const messages = { ...DEFAULT_LABELLED_MESSAGES, ...(options.messages ?? {}) };
  const keys = { ...DEFAULT_LABELLED_KEYS, ...(options.keys ?? {}) };
  const held = new Map<string, string[]>();
  for (const [id, labels] of Object.entries(options.labels ?? {})) held.set(id, [...labels]);
  let view = options.view ?? MAIN_VIEW;
  let last: { id: string; change: LabelChange } | null = null;
  let sheet: LabelSheetHandle | null = null;
  const rows = new Set<SwipeRowHandle>();

  const say = (message: string) => {
    if (!message) return;
    if (options.announce) options.announce(message);
    else if (typeof document !== 'undefined') announcePolitely(message);
  };

  const labelsOf = (id: string) => [...(held.get(id) ?? [])];

  function commit(id: string, change: LabelChange, via: LabelVia): LabelledChange | null {
    if (change.added.length === 0 && change.removed.length === 0) return null;
    held.set(id, [...change.after]);
    const message = via === 'undo' ? messages.undone : describeLabelChange(scheme, change);
    const changed: LabelledChange = { id, change, via, message };
    if (via !== 'undo') {
      last = { id, change };
      options.offerUndo?.({ message, undo: () => { api.undo(); } });
    } else {
      last = null;
    }
    say(message);
    let saved: void | Promise<void>;
    try {
      saved = options.save?.(id, [...change.after], change);
    } catch (error) {
      saved = Promise.reject(error);
    }
    if (saved && typeof (saved as Promise<void>).then === 'function') {
      (saved as Promise<void>).catch(() => {
        // Only take it back if nothing newer happened to the item meanwhile.
        if (sameLabels(held.get(id) ?? [], change.after)) {
          held.set(id, [...change.before]);
          if (last && last.id === id && last.change === change) last = null;
          say(messages.saveFailed);
          options.onChange?.({ id, change: { before: change.after, after: change.before, added: change.removed, removed: change.added }, via: 'undo', message: messages.saveFailed });
        }
      });
    }
    options.onChange?.(changed);
    return changed;
  }

  function act(id: string, action: LabelAction, via: LabelVia, row: WrapRowOptions, anchor?: HTMLElement): void {
    if (action.kind === 'more') {
      api.openMenu(id, { title: row.title, subtitle: row.subtitle, family: action.family, anchor });
      return;
    }
    commit(id, runLabelAction(scheme, labelsOf(id), action), via);
  }

  function sideActions(id: string, side: SwipeSide) {
    return swipeActions(scheme, labelsOf(id), side, { quick: options.quick }).map((action) => ({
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
    labelsOf,
    setLabels(id, labels) {
      held.set(id, [...labels]);
      // What undo would put back is no longer what the item held: reverting would overwrite the fresh labels.
      if (last?.id === id) last = null;
    },
    apply: (id, labelId, via = 'api') => commit(id, applyLabel(scheme, labelsOf(id), labelId), via),
    remove: (id, labelId, via = 'api') => commit(id, removeLabel(scheme, labelsOf(id), labelId), via),
    toggle: (id, labelId, via = 'api') => commit(id, toggleLabel(scheme, labelsOf(id), labelId), via),
    undo() {
      if (!last) {
        say(messages.nothingToUndo);
        return false;
      }
      const { id, change } = last;
      const now = labelsOf(id);
      commit(id, { before: now, after: [...change.before], added: change.before.filter((l) => !now.includes(l)), removed: now.filter((l) => !change.before.includes(l)) }, 'undo');
      return true;
    },
    view: () => view,
    setView(viewId) {
      if (viewId === view) return;
      view = viewId;
      options.onViewChange?.(view);
    },
    isVisible: (id) => inLabelView(scheme, held.get(id) ?? [], view),
    counts(ids) {
      const viewIds = api.views(ids).map((v) => v.id);
      return countLabelViews(scheme, ids.map((id) => held.get(id) ?? []), viewIds);
    },
    views(ids) {
      const extra: string[] = [];
      for (const id of ids) {
        for (const label of held.get(id) ?? []) {
          if (!familyOf(scheme, label) && !extra.includes(label)) extra.push(label);
        }
      }
      return labelViews(scheme, options.viewNames, extra);
    },
    inUse() {
      const all = new Set<string>();
      for (const labels of held.values()) for (const label of labels) all.add(label);
      return [...all];
    },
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
      rows.add(row);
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
        onAction: (action) => options.onRowAction?.(id, action),
        onClose: () => { if (sheet === opened) sheet = null; },
      });
      sheet = opened;
      return opened;
    },
    chips(id) {
      const labels = held.get(id) ?? [];
      if (labels.length === 0) return null;
      return el('span', { class: 'zodal-label-chips' }, ...labels.map((label) => {
        const def = describeLabel(scheme, label);
        const family = familyOf(scheme, label);
        const icon = (def.icon ?? family?.icon) !== undefined ? options.icons?.((def.icon ?? family?.icon)!) : undefined;
        // The same words a toast uses: "Archived", "Archived · Done", "Copied".
        return el('span', { class: 'zodal-label-chip', 'data-label': label, 'data-family': family?.id }, icon ?? null, labelStatusText(scheme, label));
      }));
    },
    filter(ids) {
      if (typeof document !== 'undefined') installLabelledStyles(document);
      const counts = api.counts(ids);
      const shown = api.views(ids).filter((v) => v.kind === 'main' || v.kind === 'all' || v.id === view || (counts[v.id] ?? 0) > 0);
      return el('div', { class: 'zodal-label-filter', role: 'group', 'aria-label': messages.show },
        ...shown.map((v) => {
          const icon = v.icon !== undefined ? options.icons?.(v.icon) : undefined;
          return el('button', {
            type: 'button',
            class: 'zodal-filter-chip',
            'data-view': v.id,
            'aria-pressed': String(v.id === view),
            onClick: () => api.setView(v.id),
          }, icon ?? null, v.name, el('span', { class: 'zodal-filter-count' }, String(counts[v.id] ?? 0)));
        }),
      );
    },
    bindKeys(list, idOf, rowOf) {
      const onKey = (e: KeyboardEvent) => {
        if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
        const target = e.target as Element;
        if (target.closest?.('input, textarea, select, [contenteditable], dialog')) return;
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
    closeAll() {
      sheet?.close();
      for (const row of rows) {
        row.close();
        if (!row.element.isConnected) {
          row.destroy();
          rows.delete(row);
        }
      }
    },
  };
  return api;
}

function sameLabels(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((label, i) => label === b[i]);
}

export { ALL_VIEW, MAIN_VIEW };
