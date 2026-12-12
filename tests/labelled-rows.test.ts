/**
 * Labelled rows: the swipe row, the row's menu, the filter chips and the controller, against the
 * accessibility contract (docs/labelled-rows.md): every action a swipe reaches is also in a
 * visible menu and on keys, revealed buttons are inert until the row is open, nothing runs before
 * release, and every change can be undone.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLabelledRows, createSwipeRow, openLabelSheet, type SwipeRowAction, type UndoOffer } from '../src/index.js';
import { TRIAGE_LABEL_SCHEME } from '@zodal/ui/logic';

const ROW_WIDTH = 360;
const BAR_WIDTH = 200;

/** jsdom has no layout: give the row and its button bars a size. */
function size(root: HTMLElement): void {
  const rect = (width: number) => () => ({ width, height: 56, top: 0, left: 0, right: width, bottom: 56, x: 0, y: 0, toJSON: () => ({}) });
  root.getBoundingClientRect = rect(ROW_WIDTH) as never;
  root.querySelectorAll<HTMLElement>('.zodal-swipe-actions').forEach((bar) => { bar.getBoundingClientRect = rect(BAR_WIDTH) as never; });
}

let clock = 0;
function pointer(target: Element, type: string, x: number, y = 20, pointerType = 'touch'): void {
  clock += 16;
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1 });
  Object.defineProperties(event, {
    pointerId: { value: 1 },
    pointerType: { value: pointerType },
    isPrimary: { value: true },
    timeStamp: { value: clock },
  });
  target.dispatchEvent(event);
}

/** Press at x=300 and move through `xs`, slowly enough that speed never decides. */
function drag(root: HTMLElement, xs: number[], pointerType = 'touch'): void {
  const content = root.querySelector('.zodal-swipe-content')!;
  pointer(content, 'pointerdown', 300, 20, pointerType);
  for (const x of xs) pointer(content, 'pointermove', x, 20, pointerType);
  const last = xs[xs.length - 1]!;
  for (let i = 0; i < 4; i += 1) pointer(content, 'pointermove', last, 20, pointerType);
}
function release(root: HTMLElement, x: number): void {
  pointer(root.querySelector('.zodal-swipe-content')!, 'pointerup', x);
}

const TRAILING: SwipeRowAction[] = [
  { id: 'more', name: 'More', kind: 'more' },
  { id: 'done', name: 'Done' },
  { id: 'archive', name: 'Archive', primary: true },
];

beforeEach(() => {
  document.body.replaceChildren();
  Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
});
afterEach(() => { vi.useRealTimers(); });

describe('createSwipeRow', () => {
  function mount(extra: Partial<Parameters<typeof createSwipeRow>[1]> = {}) {
    const onAction = vi.fn();
    const content = document.createElement('button');
    content.textContent = 'A row';
    const row = createSwipeRow(content, { trailing: TRAILING, leading: [{ id: 'save', name: 'Save', primary: true }], onAction, ...extra });
    document.body.appendChild(row.element);
    size(row.element);
    return { row, onAction, content };
  }

  it('keeps the revealed buttons inert and hidden from assistive tech while closed', () => {
    const { row } = mount();
    for (const bar of row.element.querySelectorAll('.zodal-swipe-actions')) {
      expect(bar.hasAttribute('inert')).toBe(true);
      expect(bar.getAttribute('aria-hidden')).toBe('true');
    }
    expect(row.element.querySelectorAll('[data-side="trailing"] button')).toHaveLength(3);
  });

  it('latches open on a short swipe and makes that side usable', () => {
    const { row, onAction } = mount();
    drag(row.element, [280, 200, 150]);
    expect(row.element.hasAttribute('data-dragging')).toBe(true);
    release(row.element, 150);
    expect(row.openSide()).toBe('trailing');
    expect(row.element.getAttribute('data-open')).toBe('trailing');
    expect(row.element.style.getPropertyValue('--zodal-swipe-x')).toBe(`-${BAR_WIDTH}px`);
    const bar = row.element.querySelector('[data-side="trailing"]')!;
    expect(bar.hasAttribute('inert')).toBe(false);
    expect(row.element.querySelector('[data-side="leading"]')!.hasAttribute('inert')).toBe(true);
    expect(onAction).not.toHaveBeenCalled();
  });

  it('runs a revealed button on press and closes', () => {
    const { row, onAction } = mount();
    row.open('trailing');
    row.element.querySelector<HTMLElement>('[data-action="done"]')!.click();
    expect(onAction).toHaveBeenCalledWith(TRAILING[1], 'button', 'trailing');
    expect(row.openSide()).toBeNull();
  });

  it('runs the primary action on a full swipe, on release and not before', () => {
    const { row, onAction } = mount();
    drag(row.element, [200, 100, 20]);
    expect(row.element.getAttribute('data-armed')).toBe('trailing');
    expect(onAction).not.toHaveBeenCalled();
    release(row.element, 20);
    expect(onAction).toHaveBeenCalledWith(TRAILING[2], 'full-swipe', 'trailing');
    expect(row.openSide()).toBeNull();
  });

  it('cancels a full swipe when the finger comes back before release', () => {
    const { row, onAction } = mount();
    drag(row.element, [200, 100, 20, 150, 280, 295]);
    expect(row.element.hasAttribute('data-armed')).toBe(false);
    release(row.element, 295);
    expect(onAction).not.toHaveBeenCalled();
    expect(row.openSide()).toBeNull();
  });

  it('does not full-swipe a side that has no primary action, or when switched off', () => {
    const none = mount({ trailing: TRAILING.slice(0, 2) });
    drag(none.row.element, [200, 100, 20]);
    release(none.row.element, 20);
    expect(none.onAction).not.toHaveBeenCalled();
    expect(none.row.openSide()).toBe('trailing');
    const off = mount({ fullSwipe: false });
    drag(off.row.element, [200, 100, 20]);
    release(off.row.element, 20);
    expect(off.onAction).not.toHaveBeenCalled();
  });

  it('swallows the click that follows a drag, and lets a plain tap through', () => {
    const { row, content } = mount();
    const clicked = vi.fn();
    content.addEventListener('click', clicked);
    drag(row.element, [280, 200, 150]);
    release(row.element, 150);
    content.click();
    expect(clicked).not.toHaveBeenCalled();
    row.close();
    pointer(content, 'pointerdown', 300);
    pointer(content, 'pointerup', 300);
    content.click();
    expect(clicked).toHaveBeenCalledTimes(1);
  });

  it('closes on a tap on the open row without activating it', () => {
    const { row, content } = mount();
    const clicked = vi.fn();
    content.addEventListener('click', clicked);
    row.open('trailing');
    pointer(content, 'pointerdown', 100);
    pointer(content, 'pointerup', 100);
    content.click();
    expect(row.openSide()).toBeNull();
    expect(clicked).not.toHaveBeenCalled();
  });

  it('leaves a mouse drag alone unless asked', () => {
    const { row } = mount();
    drag(row.element, [280, 200, 150], 'mouse');
    expect(row.element.hasAttribute('data-dragging')).toBe(false);
    const opted = mount({ mouse: true });
    drag(opted.row.element, [280, 200, 150], 'mouse');
    expect(opted.row.element.hasAttribute('data-dragging')).toBe(true);
  });

  it('gives a vertical move to the page', () => {
    const { row } = mount();
    const content = row.element.querySelector('.zodal-swipe-content')!;
    pointer(content, 'pointerdown', 300, 20);
    pointer(content, 'pointermove', 292, 60);
    pointer(content, 'pointermove', 150, 70);
    expect(row.element.hasAttribute('data-dragging')).toBe(false);
  });

  it('does not start on a text field or on anything marked data-no-swipe', () => {
    const { row, content } = mount();
    const more = document.createElement('span');
    more.setAttribute('data-no-swipe', '');
    content.appendChild(more);
    pointer(more, 'pointerdown', 300);
    pointer(more, 'pointermove', 150);
    expect(row.element.hasAttribute('data-dragging')).toBe(false);
  });

  it('keeps one row open at a time, and closes on Escape and on a press elsewhere', () => {
    const a = mount();
    const b = mount();
    a.row.open('trailing');
    b.row.open('leading');
    expect(a.row.openSide()).toBeNull();
    expect(b.row.openSide()).toBe('leading');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(b.row.openSide()).toBeNull();
    a.row.open('trailing');
    pointer(document.body, 'pointerdown', 10);
    expect(a.row.openSide()).toBeNull();
  });

  it('reports open and close', () => {
    const onOpenChange = vi.fn();
    const { row } = mount({ onOpenChange });
    row.open('leading');
    row.close();
    expect(onOpenChange.mock.calls).toEqual([['leading'], [null]]);
  });
});

describe('openLabelSheet', () => {
  function open(labels: string[] = [], extra: Partial<Parameters<typeof openLabelSheet>[0]> = {}) {
    const onToggle = vi.fn();
    const onAction = vi.fn();
    const sheet = openLabelSheet({
      scheme: TRIAGE_LABEL_SCHEME,
      labels,
      title: 'Which deploy path?',
      onToggle,
      onAction,
      actions: [{ id: 'copy', name: 'Copy text' }, { id: 'purge', name: 'Delete permanently', variant: 'destructive' }],
      ...extra,
    });
    return { sheet, onToggle, onAction, el: sheet.element };
  }

  it('is a dialog named by the row and lists actions, each family, then free labels', () => {
    const { el } = open();
    expect(el.tagName).toBe('DIALOG');
    expect(document.getElementById(el.getAttribute('aria-labelledby')!)!.textContent).toBe('Which deploy path?');
    expect([...el.querySelectorAll('legend')].map((l) => l.textContent)).toEqual(['Actions', 'Archive', 'Saved']);
    expect([...el.querySelectorAll('[data-family="archive"] .zodal-sheet-item')].map((b) => b.getAttribute('data-label'))).toEqual([
      'archive', 'archive/done', 'archive/stale', 'archive/filed', 'archive/noise',
    ]);
    expect(open(['urgent']).el.querySelector('[data-family=""] legend')!.textContent).toBe('Labels');
  });

  it('says where the item comes from under its title', () => {
    const { el } = open([], { subtitle: 'deploy-session@main' });
    expect(el.querySelector('.zodal-sheet-subtitle')!.textContent).toBe('deploy-session@main');
    expect(document.getElementById(el.getAttribute('aria-labelledby')!)!.textContent).toBe('Which deploy path?');
  });

  it('keeps an action placed at the end last, alone after the labels', () => {
    const { el, onAction } = open([], { actions: [{ id: 'purge', name: 'Delete', variant: 'destructive', placement: 'end' }, { id: 'copy', name: 'Copy text' }] });
    const items = [...el.querySelectorAll('.zodal-sheet-item')];
    expect(items[0]!.getAttribute('data-action')).toBe('copy');
    expect(items[items.length - 1]!.getAttribute('data-action')).toBe('purge');
    expect(el.querySelector('[data-section="end"]')!.querySelectorAll('.zodal-sheet-item')).toHaveLength(1);
    expect(el.querySelector('[data-section="actions"] [data-action="purge"]')).toBeNull();
    items[items.length - 1]!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ id: 'purge' }), expect.anything());
  });

  it('shows one "New label" row, which becomes the field when pressed', () => {
    const { el } = open();
    expect(el.querySelectorAll('input')).toHaveLength(0);
    const row = el.querySelector<HTMLElement>('[data-new]')!;
    expect(row.textContent).toBe('New label…');
    row.click();
    expect(el.querySelector('[data-new]')).toBeNull();
    expect(document.activeElement).toBe(el.querySelector('input'));
    expect([...el.querySelectorAll('select option')].map((o) => o.textContent)).toEqual(['Labels', 'Archive', 'Saved']);
  });

  it('opens under the control that opened it on a wide window, and as a sheet on a narrow one', () => {
    const anchor = document.createElement('button');
    document.body.append(anchor);
    anchor.getBoundingClientRect = () => ({ top: 100, bottom: 144, left: 900, right: 944, width: 44, height: 44, x: 900, y: 100, toJSON: () => ({}) });
    const before = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: true, media: query })) as unknown as typeof window.matchMedia;
    try {
      const wide = open([], { anchor }).el;
      expect(wide.hasAttribute('data-anchored')).toBe(true);
      expect(wide.style.top).toBe('144px');
      wide.remove();
      window.matchMedia = ((query: string) => ({ matches: false, media: query })) as unknown as typeof window.matchMedia;
      expect(open([], { anchor }).el.hasAttribute('data-anchored')).toBe(false);
    } finally {
      window.matchMedia = before;
      anchor.remove();
    }
  });

  it('makes one change per press and closes', () => {
    const { el, onToggle } = open();
    el.querySelector<HTMLElement>('[data-label="archive/stale"]')!.click();
    expect(onToggle).toHaveBeenCalledWith('archive/stale');
    expect(el.isConnected).toBe(false);
  });

  it('marks what the item holds and offers to take the family off', () => {
    const { el } = open(['archive/done', 'urgent']);
    expect(el.querySelector('[data-label="archive/done"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('[data-label="archive"]')!.textContent).toContain('Restore');
    expect(el.querySelector('[data-label="urgent"]')!.getAttribute('aria-pressed')).toBe('true');
  });

  it('offers labels people typed before, and takes a new one under a family', () => {
    const { el, onToggle } = open([], { inUse: ['saved/wait-for-bob'] });
    expect(el.querySelector('[data-label="saved/wait-for-bob"]')!.textContent).toContain('Wait for bob');
    el.querySelector<HTMLElement>('[data-new]')!.click();
    const form = el.querySelector<HTMLFormElement>('form')!;
    const input = form.querySelector('input')!;
    form.querySelector('select')!.value = 'saved';
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(form.querySelector('[role="alert"]')!.textContent).toBe('Type a name first.');
    expect(onToggle).not.toHaveBeenCalled();
    input.value = 'Ask Dana';
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(onToggle).toHaveBeenCalledWith('saved/ask-dana');
  });

  it('refuses a free label that names a family', () => {
    const { el, onToggle } = open();
    el.querySelector<HTMLElement>('[data-new]')!.click();
    const form = el.querySelector<HTMLFormElement>('form')!;
    expect(form.querySelector('select')!.value).toBe('');
    form.querySelector('input')!.value = 'Archive';
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(form.querySelector('[role="alert"]')!.textContent).toBe('That name is already used.');
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('runs a host action and closes', () => {
    const { el, onAction } = open();
    el.querySelector<HTMLElement>('[data-action="copy"]')!.click();
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ id: 'copy' }), expect.anything());
    expect(el.isConnected).toBe(false);
  });

  it('focuses the family a swipe asked for, moves with the arrows and closes on Escape', () => {
    const onClose = vi.fn();
    const { el } = open([], { focusFamily: 'saved', onClose });
    expect(document.activeElement!.getAttribute('data-label')).toBe('saved');
    el.querySelector<HTMLElement>('[data-new]')!.click();
    expect(el.querySelector('select')!.value).toBe('saved'); // a new label goes to the family the menu was opened for
    el.querySelector<HTMLElement>('[data-label="saved"]')!.focus();
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement!.getAttribute('data-label')).toBe('saved/pinned');
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(el.isConnected).toBe(false);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('createLabelledRows', () => {
  function setup(extra: Parameters<typeof createLabelledRows>[0] = {}) {
    const offers: UndoOffer[] = [];
    const said: string[] = [];
    const saved: [string, string[]][] = [];
    const changed = vi.fn();
    const rows = createLabelledRows({
      labels: { a: [], b: ['saved'], c: ['archive/done'] },
      offerUndo: (offer) => offers.push(offer),
      announce: (message) => said.push(message),
      save: (id, labels) => { saved.push([id, labels]); },
      onChange: changed,
      ...extra,
    });
    return { rows, offers, said, saved, changed };
  }

  it('hides archived items from the main view and counts each view', () => {
    const { rows } = setup();
    expect(['a', 'b', 'c'].filter(rows.isVisible)).toEqual(['a', 'b']);
    expect(rows.counts(['a', 'b', 'c'])).toEqual({ main: 2, archive: 1, saved: 1, all: 3 });
    rows.setView('archive');
    expect(['a', 'b', 'c'].filter(rows.isVisible)).toEqual(['c']);
  });

  it('applies, announces, saves, offers undo, and undoes', () => {
    const { rows, offers, said, saved, changed } = setup();
    rows.apply('a', 'archive', 'key');
    expect(rows.labelsOf('a')).toEqual(['archive']);
    expect(said).toEqual(['Archived']);
    expect(saved).toEqual([['a', ['archive']]]);
    expect(changed).toHaveBeenCalledWith(expect.objectContaining({ changes: [expect.objectContaining({ id: 'a' })], via: 'key', message: 'Archived' }));
    expect(offers).toHaveLength(1);
    offers[0]!.undo();
    expect(rows.labelsOf('a')).toEqual([]);
    expect(said).toEqual(['Archived', 'Undone']);
    expect(saved[1]).toEqual(['a', []]);
    expect(offers).toHaveLength(1);
    expect(rows.undo()).toBe(false);
    expect(said.at(-1)).toBe('Nothing to undo');
  });

  it('does nothing, and offers nothing, when the change changes nothing', () => {
    const { rows, offers, changed } = setup();
    expect(rows.apply('b', 'saved')).toBeNull();
    expect(offers).toHaveLength(0);
    expect(changed).not.toHaveBeenCalled();
  });

  it('takes a change back when saving fails', async () => {
    const { rows, said, changed } = setup({ save: () => Promise.reject(new Error('offline')) });
    rows.apply('a', 'saved');
    await Promise.resolve();
    await Promise.resolve();
    expect(rows.labelsOf('a')).toEqual([]);
    expect(said.at(-1)).toBe('Could not save. The change was taken back.');
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it('wraps a row with a menu button that reaches every swipe action', () => {
    const { rows } = setup();
    const content = document.createElement('button');
    content.textContent = 'Row A';
    const element = rows.wrapRow('a', content, { title: 'Row A' });
    document.body.appendChild(element);
    const swipe = [...element.querySelectorAll('.zodal-swipe-action')].map((b) => b.getAttribute('data-action'));
    expect(swipe).toEqual(['more:saved', 'apply:saved/pinned', 'apply:saved', 'more:archive', 'apply:archive/done', 'apply:archive']);
    const more = element.querySelector<HTMLButtonElement>('.zodal-row-more')!;
    expect(more.getAttribute('aria-label')).toBe('Actions for Row A');
    expect(more.getAttribute('aria-haspopup')).toBe('dialog');
    more.click();
    const sheet = document.querySelector('dialog.zodal-sheet')!;
    for (const id of ['saved', 'saved/pinned', 'archive', 'archive/done']) {
      expect(sheet.querySelector(`[data-label="${id}"]`)).not.toBeNull();
    }
    sheet.querySelector<HTMLElement>('[data-label="archive/done"]')!.click();
    expect(rows.labelsOf('a')).toEqual(['archive/done']);
  });

  it('applies the family on a full swipe and opens the menu from More', () => {
    vi.useFakeTimers();
    const { rows, said } = setup();
    const element = rows.wrapRow('a', document.createElement('button'), { title: 'Row A' });
    document.body.appendChild(element);
    size(element);
    drag(element, [200, 100, 20]);
    release(element, 20);
    expect(rows.labelsOf('a')).toEqual(['archive']);
    expect(said).toEqual(['Archived']);
    // The click a browser may send right after a drag is swallowed for a moment.
    vi.advanceTimersByTime(400);
    element.querySelector<HTMLElement>('[data-action="more:saved"]')!.click();
    expect(document.activeElement!.getAttribute('data-label')).toBe('saved');
  });

  it('takes a quick tap on a revealed button right after the swipe that revealed it', () => {
    const { rows } = setup();
    const element = rows.wrapRow('a', document.createElement('button'), { title: 'Row A' });
    document.body.appendChild(element);
    size(element);
    drag(element, [200, 150]);
    release(element, 150);
    expect(element.getAttribute('data-open')).toBe('trailing');
    const done = element.querySelector<HTMLElement>('[data-action="apply:archive/done"]')!;
    pointer(done, 'pointerdown', 250);
    pointer(done, 'pointerup', 250);
    done.click();
    expect(rows.labelsOf('a')).toEqual(['archive/done']);
  });

  it('lets a swipe start on the menu button, where a thumb lands, without opening the menu', () => {
    vi.useFakeTimers();
    const { rows } = setup();
    const element = rows.wrapRow('a', document.createElement('button'), { title: 'Row A' });
    document.body.appendChild(element);
    size(element);
    const more = element.querySelector<HTMLButtonElement>('.zodal-row-more')!;
    pointer(more, 'pointerdown', 300);
    for (const x of [200, 100, 20, 20, 20, 20, 20]) pointer(more, 'pointermove', x);
    pointer(more, 'pointerup', 20);
    more.click(); // the click a browser sends after the finger lifts
    expect(rows.labelsOf('a')).toEqual(['archive']);
    expect(document.querySelector('dialog.zodal-sheet')).toBeNull();
    vi.useRealTimers();
  });

  it('acts on keys only from inside the list, and never with a modifier or in a field', () => {
    const { rows } = setup();
    const list = document.createElement('div');
    const row = document.createElement('button');
    row.dataset.id = 'a';
    const field = document.createElement('input');
    list.append(row, field);
    const outside = document.createElement('button');
    document.body.append(list, outside);
    rows.bindKeys(list, (target) => (target as HTMLElement).dataset.id ?? null, () => 'Row A');
    const key = (target: Element, k: string, init: KeyboardEventInit = {}) => target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }));
    key(outside, 'e');
    key(field, 'e');
    key(row, 'e', { ctrlKey: true });
    key(row, 'E', { shiftKey: true });
    key(row, 'e', { repeat: true });
    key(row, 'e', { isComposing: true });
    row.dispatchEvent(new Event('keydown', { bubbles: true })); // a keydown with no key (autofill) must not throw
    expect(rows.labelsOf('a')).toEqual([]);
    key(row, 'e');
    expect(rows.labelsOf('a')).toEqual(['archive']);
    key(row, 's');
    expect(rows.labelsOf('a')).toEqual(['saved']);
    key(row, 'z');
    expect(rows.labelsOf('a')).toEqual(['archive']);
    key(row, 'l');
    expect(document.querySelector('dialog.zodal-sheet')).not.toBeNull();
  });

  it('draws the filter chips with counts, hiding empty label views', () => {
    const { rows } = setup({ labels: { a: [], b: ['saved', 'copied'] } });
    const onView = vi.fn();
    const withView = createLabelledRows({ labels: { a: [], b: ['saved', 'copied'] }, onViewChange: onView, viewNames: { main: 'Open' } });
    const bar = withView.filter(['a', 'b']);
    expect(bar.getAttribute('role')).toBe('group');
    expect([...bar.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Open2', 'Saved1', 'Copied1', 'All2']);
    expect(bar.querySelector('[data-view="main"]')!.getAttribute('aria-pressed')).toBe('true');
    bar.querySelector<HTMLElement>('[data-view="saved"]')!.click();
    expect(onView).toHaveBeenCalledWith('saved');
    expect(withView.view()).toBe('saved');
    expect(rows.chips('b')!.textContent).toBe('SavedCopied');
    expect(rows.chips('a')).toBeNull();
    // The general label reads as the state ("Archived"); a specific one names its family.
    rows.setLabels('a', ['archive']);
    expect(rows.chips('a')!.textContent).toBe('Archived');
    rows.setLabels('a', ['archive/done']);
    expect(rows.chips('a')!.textContent).toBe('Archived · Done');
    rows.setLabels('a', []);
  });

  it('opens the menu from the row\'s button with its title, its subtitle and the way back\'s own icon', () => {
    const icons = vi.fn((name: string) => name);
    const { rows } = setup({ icons });
    rows.setLabels('a', ['archive/done']);
    const row = rows.wrapRow('a', document.createElement('div'), { title: 'Which deploy path?', subtitle: 'deploy-session@main' });
    document.body.append(row);
    const more = row.querySelector<HTMLElement>('.zodal-row-more')!;
    expect(more.getAttribute('aria-label')).toBe('Actions for Which deploy path?');
    more.click();
    const sheet = document.querySelector('dialog.zodal-sheet')!;
    expect(sheet.querySelector('.zodal-sheet-title')!.textContent).toBe('Which deploy path?');
    expect(sheet.querySelector('.zodal-sheet-subtitle')!.textContent).toBe('deploy-session@main');
    expect(sheet.querySelector('[data-label="archive"]')!.textContent).toContain('Restore');
    expect(icons).toHaveBeenCalledWith('archive-restore');
    rows.closeAll();
    rows.setLabels('a', []);
    row.remove();
  });

  it('undoes nothing when fresh data already replaced what the change added', () => {
    const { rows, said } = setup();
    rows.apply('a', 'archive');
    rows.setLabels('a', ['saved']);
    expect(rows.undo()).toBe(false);
    expect(rows.labelsOf('a')).toEqual(['saved']);
    expect(said[said.length - 1]).toBe('Nothing to undo');
    rows.setLabels('a', []);
  });

  it('runs the host\'s own row actions from the menu', () => {
    const onRowAction = vi.fn();
    const { rows } = setup({ rowActions: () => [{ id: 'copy-ref', name: 'Copy reference' }], onRowAction });
    rows.openMenu('a', { title: 'Row A' }).element.querySelector<HTMLElement>('[data-action="copy-ref"]')!.click();
    expect(onRowAction).toHaveBeenCalledWith('a', expect.objectContaining({ id: 'copy-ref' }), expect.anything());
  });
});

describe('what the reviews proved', () => {
  function rowsWith(extra: Parameters<typeof createLabelledRows>[0] = {}) {
    const offers: UndoOffer[] = [];
    const changed = vi.fn();
    const rows = createLabelledRows({ labels: { a: [], b: [], c: ['urgent'] }, offerUndo: (o) => offers.push(o), announce: () => {}, onChange: changed, ...extra });
    return { rows, offers, changed };
  }

  it("a toast's Undo takes back its own change, not the newest one", () => {
    const { rows, offers } = rowsWith();
    rows.apply('a', 'archive');
    rows.apply('b', 'archive');
    offers[0]!.undo();
    expect(rows.labelsOf('a')).toEqual([]);
    expect(rows.labelsOf('b')).toEqual(['archive']);
    expect(rows.undo()).toBe(true);
    expect(rows.labelsOf('b')).toEqual([]);
  });

  it('labels several items as one change, with one toast and one undo', () => {
    const { rows, offers, changed } = rowsWith();
    const done = rows.apply(['a', 'b', 'c'], 'archive', { message: '3 archived' })!;
    expect(done.changes.map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(offers.map((o) => o.message)).toEqual(['3 archived']);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(rows.undo()).toBe(true);
    expect([rows.labelsOf('a'), rows.labelsOf('b'), rows.labelsOf('c')]).toEqual([[], [], ['urgent']]);
  });

  it('keeps undo when fresh data brings the same labels', () => {
    const { rows } = rowsWith();
    rows.apply('a', 'archive');
    rows.setLabels('a', ['archive']);
    expect(rows.undo()).toBe(true);
    expect(rows.labelsOf('a')).toEqual([]);
  });

  it('a typed label is put on, never taken off', () => {
    const onToggle = vi.fn();
    const sheet = openLabelSheet({ scheme: TRIAGE_LABEL_SCHEME, labels: ['urgent', 'archive/done'], title: 'Row', onToggle });
    const type = (text: string, group?: string) => {
      sheet.element.querySelector<HTMLElement>('[data-new]')?.click();
      const form = sheet.element.querySelector('form')!;
      form.querySelector('input')!.value = text;
      if (group !== undefined) form.querySelector('select')!.value = group;
      form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    };
    type('Urgent');
    expect(onToggle).not.toHaveBeenCalled(); // the item holds it: nothing to do, and certainly not a removal
    const again = openLabelSheet({ scheme: TRIAGE_LABEL_SCHEME, labels: ['archive/done'], title: 'Row', onToggle });
    again.element.querySelector<HTMLElement>('[data-new]')!.click();
    const form = again.element.querySelector('form')!;
    form.querySelector('input')!.value = 'done';
    form.querySelector('select')!.value = 'archive';
    form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    expect(onToggle).not.toHaveBeenCalled();
    expect(form.querySelector('input')!.getAttribute('maxlength')).toBe('40');
  });

  it('hands a host action a way to show its result in place, and closeAll can leave the menu', () => {
    const rows = createLabelledRows({
      labels: { a: [] },
      announce: () => {},
      rowActions: () => [{ id: 'copy', name: 'Copy text', keepOpen: true }],
      onRowAction: (_id, _action, handle) => { handle.setText('Copied'); rows.closeAll({ sheet: false }); },
    });
    const sheet = rows.openMenu('a', { title: 'Row A' });
    sheet.element.querySelector<HTMLElement>('[data-action="copy"]')!.click();
    expect(sheet.element.isConnected).toBe(true);
    expect(sheet.element.querySelector('[data-action="copy"] .zodal-sheet-text')!.textContent).toBe('Copied');
    rows.closeAll();
    expect(sheet.element.isConnected).toBe(false);
  });

  it('ends the gesture when the finger is lifted outside the row', () => {
    const onAction = vi.fn();
    const content = document.createElement('button');
    const row = createSwipeRow(content, { trailing: TRAILING, onAction, mouse: true });
    document.body.appendChild(row.element);
    size(row.element);
    drag(row.element, [280, 200], 'mouse');
    expect(row.element.hasAttribute('data-dragging')).toBe(true);
    pointer(document.body, 'pointerup', 200, 20, 'mouse'); // released over something else
    expect(row.element.hasAttribute('data-dragging')).toBe(false);
    pointer(content, 'pointermove', 20, 20, 'mouse'); // hovering afterwards moves nothing
    expect(row.element.hasAttribute('data-dragging')).toBe(false);
    expect(onAction).not.toHaveBeenCalled();
  });

  it('a mouse move with no button down ends a drag whose release was never heard', () => {
    const content = document.createElement('button');
    const row = createSwipeRow(content, { trailing: TRAILING, onAction: vi.fn(), mouse: true });
    document.body.appendChild(row.element);
    size(row.element);
    drag(row.element, [280, 200], 'mouse');
    const move = new MouseEvent('pointermove', { bubbles: true, clientX: 100, clientY: 20, buttons: 0 });
    Object.defineProperties(move, { pointerId: { value: 1 }, pointerType: { value: 'mouse' }, isPrimary: { value: true } });
    content.dispatchEvent(move);
    expect(row.element.hasAttribute('data-dragging')).toBe(false);
  });

  it('a touch goes on when the element pressed loses its implicit capture to the row', () => {
    // A browser captures a touch on the element pressed; when the row takes the pointer, that
    // element is told it lost it, and the event bubbles through the row. Only the row's own loss ends the drag.
    const content = document.createElement('button');
    const row = createSwipeRow(content, { trailing: TRAILING, onAction: vi.fn() });
    document.body.appendChild(row.element);
    size(row.element);
    drag(row.element, [280, 200]);
    const lost = (target: Element) => {
      const event = new Event('lostpointercapture', { bubbles: true });
      Object.defineProperties(event, { pointerId: { value: 1 } });
      target.dispatchEvent(event);
    };
    lost(content);
    expect(row.element.hasAttribute('data-dragging')).toBe(true);
    lost(row.element);
    expect(row.element.hasAttribute('data-dragging')).toBe(false);
  });

  it('holds no reference to a wrapped row, and closeAll still closes the open one', () => {
    const { rows } = rowsWith();
    const element = rows.wrapRow('a', document.createElement('button'), { title: 'Row A' });
    document.body.appendChild(element);
    size(element);
    drag(element, [280, 200, 150]);
    release(element, 150);
    expect(element.getAttribute('data-open')).toBe('trailing');
    rows.closeAll();
    expect(element.hasAttribute('data-open')).toBe(false);
  });

  it('says its own words in another language', () => {
    const said: string[] = [];
    const rows = createLabelledRows({ labels: { a: ['urgent'], b: [] }, announce: (m) => said.push(m), messages: { removed: '{name} retiré', many: '{count} éléments : {text}', more: 'Plus' } });
    rows.remove('a', 'urgent');
    rows.apply(['a', 'b'], 'archive');
    expect(said).toEqual(['Urgent retiré', '2 éléments : Archived']);
    const element = rows.wrapRow('b', document.createElement('button'), { title: 'B' });
    expect(element.querySelector('[data-kind="more"]')!.textContent).toBe('Plus');
  });
});
