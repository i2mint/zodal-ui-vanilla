// @vitest-environment jsdom
/** The row menu's copy action, and a view the host holds (#34). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COPIED_MS, FEEDBACK_MS, copyAction, copyText, createLabelledRows, type RowActionHandle } from '../src/index.js';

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
  });

  it('claims nothing when the textarea cannot take the focus', async () => {
    document.execCommand = vi.fn(() => true);
    const focus = vi.spyOn(HTMLTextAreaElement.prototype, 'focus').mockImplementation(() => {});
    expect(await copyAction({ text: 'x' })(handle())).toBe('failed');
    expect(document.execCommand).not.toHaveBeenCalled();
    focus.mockRestore();
  });
});

describe('a row whose close was taken back', () => {
  const answered = async (writeText = () => Promise.resolve()) => {
    vi.useFakeTimers();
    clipboard(writeText);
    const rows = createLabelledRows({
      rowActions: () => [{ id: 'copy', name: 'Copy link', hint: 'the address', keepOpen: true }],
      onRowAction: (_id, _action, row) => void copyAction({ text: 'x' })(row),
    });
    const sheet = rows.openMenu('a', { title: 'A' });
    const row = sheet.element.querySelector<HTMLButtonElement>('[data-action="copy"]')!;
    row.click();
    await vi.advanceTimersByTimeAsync(0);
    return { sheet, row };
  };

  it('gets its words back on the next click or key, not while the pointer is down', async () => {
    for (const use of [(at: Element) => (at as HTMLElement).click(), (at: Element) => at.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))]) {
      const { sheet, row } = await answered();
      const title = sheet.element.querySelector('h2')!;
      title.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      expect(row.textContent).toBe('Copied');
      use(title);
      expect(row.textContent).toBe('Copy linkthe address');
      sheet.close();
    }
  });

  it('leaves another action’s own words, also when it closes after them', async () => {
    vi.useFakeTimers();
    const rows = createLabelledRows({
      rowActions: () => [{ id: 'pin', name: 'Pin', keepOpen: true }],
      onRowAction: (_id, _action, row) => {
        row.setText('Pinned');
        row.closeAfter(1000);
      },
    });
    const sheet = rows.openMenu('a', { title: 'A' });
    const row = sheet.element.querySelector<HTMLButtonElement>('[data-action="pin"]')!;
    row.click();
    sheet.element.querySelector('h2')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(row.textContent).toBe('Pinned');
    sheet.close();
  });

  it('says it again when pressed again', async () => {
    const { row } = await answered();
    row.click();
    expect(row.textContent).toBe('Copy linkthe address');
    await vi.advanceTimersByTimeAsync(0);
    expect(row.textContent).toBe('Copied');
  });
});

describe('the textarea path, where the place beside the pressed element will not do', () => {
  const setup = (html: string) => {
    document.body.innerHTML = html;
    const copied: Node[] = [];
    document.execCommand = vi.fn(() => (copied.push(document.activeElement!.parentNode!), true));
    return copied;
  };
  const at = (selector: string) => document.querySelector(selector)!;

  it('goes on to the body from a parent that cannot hold the focus, and from a canvas', async () => {
    for (const html of ['<fieldset disabled><button></button></fieldset>', '<canvas><button></button></canvas>']) {
      const copied = setup(html);
      expect(await copyText('x', null, document, at('button'))).toBe('copied');
      expect(copied).toEqual([document.body]);
    }
  });

  it('stays in the dialog when the dialog itself was pressed', async () => {
    const copied = setup('<dialog open></dialog>');
    const focus = HTMLTextAreaElement.prototype.focus;
    // Outside a modal dialog nothing takes the focus.
    const inert = vi.spyOn(HTMLTextAreaElement.prototype, 'focus').mockImplementation(function (this: HTMLTextAreaElement) {
      if (this.closest('dialog')) focus.call(this);
    });
    expect(await copyText('x', null, document, at('dialog'))).toBe('copied');
    expect(copied).toEqual([at('dialog')]);
    inert.mockRestore();
  });

  it('does not throw for the root element', async () => {
    const copied = setup('');
    expect(await copyText('x', null, document, document.documentElement)).toBe('copied');
    expect(copied).toEqual([document.body]);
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
