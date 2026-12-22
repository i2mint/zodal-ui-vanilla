// @vitest-environment jsdom
/** The row menu's copy action, and a view the host holds (#34). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COPIED_MS, FEEDBACK_MS, copyAction, createLabelledRows, type RowActionHandle } from '../src/index.js';

const handle = (): RowActionHandle => ({ setText: vi.fn(), close: vi.fn() });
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
    expect(row.close).not.toHaveBeenCalled();
    vi.advanceTimersByTime(COPIED_MS);
    expect(row.close).toHaveBeenCalledTimes(1);
  });

  it('says it could not and leaves the menu open', async () => {
    vi.useFakeTimers();
    clipboard(() => Promise.reject(new Error('refused')));
    const row = handle();
    expect(await copyAction({ text: 'x' })(row)).toBe('failed');
    expect(row.setText).toHaveBeenCalledWith('Could not copy');
    vi.advanceTimersByTime(10 * COPIED_MS);
    expect(row.close).not.toHaveBeenCalled();
  });

  it('falls back to the copy command inside the open menu, where the page is not inert', async () => {
    let host: Element | null = null;
    document.execCommand = vi.fn(() => {
      host = document.querySelector('textarea')!.parentElement;
      return true;
    });
    const rows = createLabelledRows({
      rowActions: () => [{ id: 'copy', name: 'Copy link', keepOpen: true }],
      onRowAction: (_id, _action, row) => void copyAction({ text: 'x' })(row),
    });
    const sheet = rows.openMenu('a', { title: 'A' });
    const button = sheet.element.querySelector<HTMLButtonElement>('[data-action="copy"]')!;
    button.focus();
    button.click();
    expect(host).toBe(sheet.element);
    await Promise.resolve();
    await Promise.resolve();
    expect(button.querySelector('.zodal-sheet-text')!.textContent).toBe('Copied');
    expect(button.querySelector('[aria-live="polite"]')).not.toBeNull();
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
    expect(rows.isVisible('a')).toBe(false);
  });

  it('tells onViewChange of a press that does not move its own view', () => {
    const onViewChange = vi.fn();
    const rows = createLabelledRows({ labels: { a: ['archive'] }, onViewChange });
    chip(rows.filter(ids, { view: 'archive' }), 'main').click();
    expect(onViewChange).toHaveBeenCalledWith('main');
  });

  it('keeps its own view when given none', () => {
    const rows = createLabelledRows({ labels: { a: ['archive'] } });
    chip(rows.filter(ids), 'archive').click();
    expect(rows.view()).toBe('archive');
    expect(rows.isVisible('a')).toBe(true);
  });
});
