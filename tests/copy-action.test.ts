// @vitest-environment jsdom
/** The row menu's copy action, and a view the host holds (#34). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COPIED_MS, FEEDBACK_MS, copyAction, createLabelledRows, type RowActionHandle } from '../src/index.js';

const handle = (): RowActionHandle => ({ setText: vi.fn(), close: vi.fn(), closeAfter: vi.fn(), element: document.body });
const clipboard = (writeText: (text: string) => Promise<void>) =>
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, 'clipboard');
  Reflect.deleteProperty(document, 'execCommand');
  document.body.replaceChildren();
});

describe('copyAction', () => {
  it('keeps its timing to the feedback numbers', () => {
    expect(COPIED_MS).toBe(FEEDBACK_MS.flow + 600);
  });

  it('writes inside the press, says so in the row, then closes the menu', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn(() => Promise.resolve());
    clipboard(writeText);
    const row = handle();
    const done = copyAction({ text: () => 'https://example.org', done: 'Link copied' })(row);
    expect(writeText).toHaveBeenCalledWith('https://example.org');
    expect(await done).toBe('copied');
    expect(row.setText).toHaveBeenCalledWith('Link copied');
    expect(row.closeAfter).toHaveBeenCalledWith(COPIED_MS);
  });

  it('says it could not and leaves the menu open', async () => {
    vi.useFakeTimers();
    clipboard(() => Promise.reject(new Error('refused')));
    const row = handle();
    expect(await copyAction({ text: 'x' })(row)).toBe('failed');
    expect(row.setText).toHaveBeenCalledWith('Could not copy');
    expect(row.closeAfter).not.toHaveBeenCalled();
  });

  it('does not write an empty text over the clipboard', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    clipboard(writeText);
    expect(await copyAction({ text: () => '' })(handle())).toBe('failed');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('closes the menu after the answer, but not one the person has moved on in', async () => {
    vi.useFakeTimers();
    clipboard(() => Promise.resolve());
    const open = async () => {
      const rows = createLabelledRows({
        rowActions: () => [{ id: 'copy', name: 'Copy link', keepOpen: true }],
        onRowAction: (_id, _action, row) => void copyAction({ text: 'x' })(row),
      });
      const sheet = rows.openMenu('a', { title: 'A' });
      sheet.element.querySelector<HTMLButtonElement>('[data-action="copy"]')!.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(sheet.element.querySelector('[role="status"]')!.textContent).toBe('Copied');
      return sheet;
    };
    const left = await open();
    await vi.advanceTimersByTimeAsync(COPIED_MS);
    expect(left.element.isConnected).toBe(false);
    const used = await open();
    used.element.querySelector<HTMLButtonElement>('[data-new]')!.click();
    expect(used.element.querySelector('[data-action="copy"] .zodal-sheet-text')!.textContent).toBe('Copy link');
    await vi.advanceTimersByTimeAsync(10 * COPIED_MS);
    expect(used.element.isConnected).toBe(true);
  });

  it('leaves a menu used while the clipboard was still writing', async () => {
    vi.useFakeTimers();
    let written = () => {};
    clipboard(() => new Promise<void>((resolve) => (written = resolve)));
    const rows = createLabelledRows({
      rowActions: () => [{ id: 'copy', name: 'Copy link', keepOpen: true }],
      onRowAction: (_id, _action, row) => void copyAction({ text: 'x' })(row),
    });
    const sheet = rows.openMenu('a', { title: 'A' });
    const row = sheet.element.querySelector<HTMLButtonElement>('[data-action="copy"]')!;
    row.click();
    sheet.element.querySelector<HTMLButtonElement>('[data-new]')!.click();
    written();
    await vi.advanceTimersByTimeAsync(0);
    expect(row.textContent).toContain('Copied');
    await vi.advanceTimersByTimeAsync(10 * COPIED_MS);
    expect(sheet.element.isConnected).toBe(true);
    expect(row.textContent).toContain('Copy link');
  });

  it('claims nothing when the textarea cannot take the focus', async () => {
    document.execCommand = vi.fn(() => true);
    const focus = vi.spyOn(HTMLTextAreaElement.prototype, 'focus').mockImplementation(() => {});
    expect(await copyAction({ text: 'x' })(handle())).toBe('failed');
    expect(document.execCommand).not.toHaveBeenCalled();
    focus.mockRestore();
  });
});

describe('a view the host holds', () => {
  const ids = ['a', 'b'];
  const chip = (bar: HTMLElement, view: string) => bar.querySelector<HTMLButtonElement>(`[data-view="${view}"]`)!;

  it('draws the view it is given and hands the choice back', () => {
    const rows = createLabelledRows({ labels: { a: ['archive'] } });
    expect(rows.controller.inView('a', 'archive')).toBe(true);
    const onSelect = vi.fn();
    const bar = rows.filter(ids, { view: 'archive', onSelect });
    expect(chip(bar, 'archive').getAttribute('aria-pressed')).toBe('true');
    chip(bar, 'main').click();
    expect(onSelect).toHaveBeenCalledWith('main');
    expect(rows.view()).toBe('main');
    chip(bar, 'archive').click();
    expect(rows.view()).toBe('main');
  });

  it('keeps its own view when given none', () => {
    const rows = createLabelledRows({ labels: { a: ['archive'] } });
    chip(rows.filter(ids), 'archive').click();
    expect(rows.view()).toBe('archive');
    expect(rows.isVisible('a')).toBe(true);
  });
});
