/** Audio and video content cells play in place (zodal#114). */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { contentCellRenderers } from '../src/index.js';

const draw = (ref: object) => {
  const cell = contentCellRenderers[0]!.renderer({ value: ref, config: {} as any, row: {} }) as HTMLElement;
  document.body.appendChild(cell);
  return cell;
};
const run = (fn: () => unknown) => void fn();
const ref = (mimeType: string, url: string | undefined = '/f') => ({ _tag: 'ContentRef', field: 'take', itemId: '1', mimeType, url });
afterEach(() => document.body.replaceChildren());

describe('media content cells', () => {
  for (const [mime, tag] of [['audio/mpeg', 'AUDIO'], ['video/mp4', 'VIDEO']] as const) {
    it(`${mime} is a lazy ${tag.toLowerCase()} player, not a download`, () => {
      const player = draw(ref(mime));
      expect(player.tagName).toBe(tag);
      expect(player.getAttribute('src')).toBe('/f');
      expect(player.getAttribute('preload')).toBe('none');
      expect(player.hasAttribute('controls')).toBe(true);
    });
  }

  it('keeps the download link for other types, and a placeholder without a url', () => {
    expect(draw(ref('application/pdf')).tagName).toBe('A');
    expect(draw({ ...ref('audio/mpeg'), url: undefined }).tagName).toBe('SPAN');
  });

  it('starting one player pauses the one already playing', () => {
    const first = draw(ref('audio/mpeg')) as HTMLMediaElement;
    const second = draw(ref('video/mp4')) as HTMLMediaElement;
    Object.defineProperty(first, 'paused', { value: false });
    first.pause = vi.fn();
    second.pause = vi.fn();
    run(() => second.dispatchEvent(new Event('play', { bubbles: true })));
    expect(first.pause).toHaveBeenCalled();
    expect(second.pause).not.toHaveBeenCalled();
  });

  it('a click on the player does not reach the row', () => {
    const onRow = vi.fn();
    const player = draw(ref('audio/mpeg')) as HTMLElement;
    document.body.addEventListener('click', onRow);
    run(() => player.click());
    document.body.removeEventListener('click', onRow);
    expect(onRow).not.toHaveBeenCalled();
  });
});
