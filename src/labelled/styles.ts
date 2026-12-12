/**
 * The default look of labelled rows: the swipe row, its revealed buttons, the row's menu sheet,
 * the label chips and the filter chips. Every class is inside `:where`, so any class rule of the
 * host wins, and every colour is a custom property with a fallback, so a host themes it by
 * setting properties, never by overriding rules. The buttons and the field keep their element
 * name outside `:where` (`button:where(.zodal-swipe-action)`): a host's reset such as
 * `button { color: inherit; background: none }` is not a decision about these controls, and it
 * would otherwise blank a revealed button's label.
 *
 * Layout facts the behaviour relies on (keep them when restyling): the row is `overflow: hidden`
 * with `touch-action: pan-y`; the content is opaque and moves by `--zodal-swipe-x`; the buttons
 * sit under it and stretch to `--zodal-swipe-reveal`.
 */

import { el } from '../dom.js';

/** From this width (CSS px) the row's menu is a panel, not a sheet from the bottom. */
export const SHEET_WIDE_PX = 640;

export const LABELLED_CSS = `
:where(.zodal-swipe) { position: relative; overflow: hidden; touch-action: pan-y; border-radius: var(--zodal-row-radius, var(--radius, 8px)); }
:where(.zodal-swipe-content) { position: relative; z-index: 1; display: flex; align-items: stretch; background: var(--zodal-row-bg, var(--background, Canvas)); transform: translateX(var(--zodal-swipe-x, 0px)); transition: transform 180ms ease-out; }
:where(.zodal-swipe[data-dragging]) > :where(.zodal-swipe-content) { transition: none; }
:where(.zodal-swipe-content) > :where(:first-child) { flex: 1 1 auto; min-width: 0; }
:where(.zodal-swipe-actions) { position: absolute; top: 0; bottom: 0; display: flex; min-width: var(--zodal-swipe-reveal, 0px); }
:where(.zodal-swipe-actions[data-side="leading"]) { inset-inline-start: 0; flex-direction: row-reverse; }
:where(.zodal-swipe-actions[data-side="trailing"]) { inset-inline-end: 0; }
:where(.zodal-swipe:not([data-open], [data-dragging])) > :where(.zodal-swipe-actions) { visibility: hidden; transition: visibility 0s linear 180ms; }
button:where(.zodal-swipe-action) { flex: 0 0 auto; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; min-width: var(--zodal-swipe-action-width, 4.5rem); padding: 0 .5rem; border: 0; margin: 0; font: inherit; font-size: var(--zodal-swipe-action-font, .75rem); color: var(--zodal-swipe-fg, #fff); background: var(--zodal-swipe-bg, #5c6370); cursor: pointer; overflow: hidden; white-space: nowrap; transition: flex-basis 120ms ease-out, opacity 120ms ease-out, min-width 120ms ease-out, padding 120ms ease-out; }
button:where(.zodal-swipe-action[data-kind="more"]) { background: var(--zodal-swipe-more-bg, #5c6370); }
:where(.zodal-swipe-actions[data-side="trailing"]) > button:where(.zodal-swipe-action:not([data-kind="more"])) { background: var(--zodal-swipe-trailing-soft, #6b5a8e); }
:where(.zodal-swipe-actions[data-side="leading"]) > button:where(.zodal-swipe-action:not([data-kind="more"])) { background: var(--zodal-swipe-leading-soft, #8a6417); }
:where(.zodal-swipe-actions[data-side="trailing"]) > button:where(.zodal-swipe-action[data-primary]) { flex: 1 0 auto; background: var(--zodal-swipe-trailing, #54417a); align-items: flex-start; padding-inline-start: 1.1rem; }
:where(.zodal-swipe-actions[data-side="leading"]) > button:where(.zodal-swipe-action[data-primary]) { flex: 1 0 auto; background: var(--zodal-swipe-leading, #6f4e0b); align-items: flex-end; padding-inline-end: 1.1rem; }
:where(.zodal-swipe[data-armed]) button:where(.zodal-swipe-action:not([data-primary])) { flex-basis: 0; min-width: 0; padding: 0; opacity: 0; }
button:where(.zodal-swipe-action:focus-visible) { outline: 2px solid var(--zodal-focus, currentColor); outline-offset: -3px; }
:where(.zodal-swipe-action svg) { width: 1.25rem; height: 1.25rem; }
button:where(.zodal-row-more) { flex: 0 0 auto; align-self: center; display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px; border: 0; background: none; color: var(--muted-foreground, inherit); font: inherit; cursor: pointer; border-radius: var(--radius, 8px); }
button:where(.zodal-row-more:hover) { background: var(--muted, rgba(127,127,127,.15)); }
button:where(.zodal-row-more:focus-visible) { outline: 2px solid var(--zodal-focus, currentColor); outline-offset: -2px; }
:where(.zodal-row-more svg) { width: 1.25rem; height: 1.25rem; }
:where(.zodal-label-chips) { display: flex; flex-wrap: wrap; gap: .25rem; }
:where(.zodal-label-chip) { display: inline-flex; align-items: center; gap: .25rem; padding: 0 .4rem; min-height: 1.25rem; border: 1px solid var(--border, rgba(127,127,127,.4)); border-radius: 999px; font-size: var(--zodal-chip-font, .75rem); color: var(--muted-foreground, inherit); white-space: nowrap; }
:where(.zodal-label-chip svg) { width: .8rem; height: .8rem; }
:where(.zodal-label-filter) { display: flex; flex-wrap: wrap; gap: .4rem; align-items: center; }
button:where(.zodal-filter-chip) { display: inline-flex; align-items: center; gap: .35rem; min-height: 44px; padding: 0 .8rem; border: 1px solid var(--border, rgba(127,127,127,.4)); border-radius: 999px; background: none; color: inherit; font: inherit; font-size: var(--zodal-chip-font, .875rem); cursor: pointer; }
button:where(.zodal-filter-chip[aria-pressed="true"]) { background: var(--foreground, CanvasText); color: var(--background, Canvas); border-color: transparent; }
button:where(.zodal-filter-chip:focus-visible) { outline: 2px solid var(--zodal-focus, currentColor); outline-offset: 2px; }
:where(.zodal-filter-count) { font-variant-numeric: tabular-nums; opacity: .75; }
:where(.zodal-filter-chip svg) { width: 1rem; height: 1rem; }
:where(dialog.zodal-sheet) { box-sizing: border-box; width: 100%; max-width: 100%; max-height: 85dvh; margin: auto 0 0; padding: .5rem .75rem calc(.75rem + env(safe-area-inset-bottom, 0px)); border: 1px solid var(--border, rgba(127,127,127,.4)); border-radius: 14px 14px 0 0; background: var(--popover, var(--background, Canvas)); color: var(--foreground, CanvasText); overflow: auto; overscroll-behavior: contain; }
:where(dialog.zodal-sheet)::backdrop { background: rgba(0,0,0,.45); }
:where(dialog.zodal-sheet:not([open])) { display: none; }
@media (min-width: ${SHEET_WIDE_PX}px) {
  :where(dialog.zodal-sheet) { width: 24rem; margin: auto; border-radius: 14px; max-height: 80dvh; }
  :where(dialog.zodal-sheet[data-anchored]) { position: fixed; margin: 0; box-shadow: 0 8px 28px rgba(0,0,0,.28); }
  :where(dialog.zodal-sheet[data-anchored])::backdrop { background: transparent; }
}
:where(.zodal-sheet-head) { display: flex; align-items: center; gap: .5rem; position: sticky; top: -.5rem; margin: -.5rem -.75rem 0; padding: .5rem .25rem .25rem .75rem; background: inherit; z-index: 1; }
:where(.zodal-sheet-heading) { flex: 1 1 auto; min-width: 0; }
:where(.zodal-sheet-title) { margin: 0; font-size: 1rem; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
:where(.zodal-sheet-subtitle) { margin: 0; font-size: .75rem; color: var(--muted-foreground, inherit); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
button:where(.zodal-sheet-close) { flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; border-radius: var(--radius, 8px); }
:where(.zodal-sheet-section) { margin: .5rem 0 0; padding: 0; border: 0; }
:where(.zodal-sheet-legend) { padding: 0 .5rem; margin: 0 0 .15rem; font-size: .75rem; color: var(--muted-foreground, inherit); }
:where(.zodal-sheet-section[data-section="end"]) { margin-top: .5rem; padding-top: .5rem; border-top: 1px solid var(--border, rgba(127,127,127,.4)); }
button:where(.zodal-sheet-item) { display: flex; align-items: center; gap: .6rem; width: 100%; min-height: 44px; padding: .25rem .5rem; border: 0; border-radius: var(--radius, 8px); background: none; color: inherit; font: inherit; text-align: start; cursor: pointer; }
button:where(.zodal-sheet-item:hover) { background: var(--muted, rgba(127,127,127,.15)); }
button:where(.zodal-sheet-item:focus-visible) { outline: 2px solid var(--zodal-focus, currentColor); outline-offset: -2px; }
button:where(.zodal-sheet-item[aria-pressed="true"]) { font-weight: 600; }
button:where(.zodal-sheet-item[data-variant="destructive"]) { color: var(--destructive, #b3261e); }
:where(.zodal-sheet-icon) { flex: 0 0 1.25rem; display: inline-flex; justify-content: center; }
:where(.zodal-sheet-icon svg) { width: 1.25rem; height: 1.25rem; }
:where(.zodal-sheet-text) { flex: 1 1 auto; min-width: 0; }
:where(.zodal-sheet-hint) { display: block; font-size: .75rem; font-weight: 400; color: var(--muted-foreground, inherit); opacity: .8; }
:where(.zodal-sheet-check) { flex: 0 0 auto; display: inline-flex; }
:where(.zodal-sheet-check svg, .zodal-sheet-close svg) { width: 1.25rem; height: 1.25rem; }
:where(.zodal-sheet-new) { display: flex; gap: .4rem; padding: .15rem .5rem .25rem; }
:where(.zodal-sheet-new) input { flex: 1 1 auto; min-width: 0; min-height: 44px; padding: 0 .6rem; border: 1px solid var(--border, rgba(127,127,127,.4)); border-radius: var(--radius, 8px); background: none; color: inherit; font: inherit; font-size: 1rem; }
:where(.zodal-sheet-new) select { flex: 0 1 auto; min-width: 0; min-height: 44px; padding: 0 .4rem; border: 1px solid var(--border, rgba(127,127,127,.4)); border-radius: var(--radius, 8px); background: none; color: inherit; font: inherit; }
:where(.zodal-sheet-new) button { flex: 0 0 auto; min-height: 44px; padding: 0 .8rem; border: 1px solid var(--border, rgba(127,127,127,.4)); border-radius: var(--radius, 8px); background: none; color: inherit; font: inherit; cursor: pointer; }
:where(.zodal-sheet-error) { margin: 0; padding: 0 .5rem; font-size: .75rem; color: var(--destructive, #b3261e); }
@media (prefers-reduced-motion: reduce) {
  :where(.zodal-swipe-content), button:where(.zodal-swipe-action) { transition: none; }
}
`;

const styled = new WeakSet<Document>();

/** Add {@link LABELLED_CSS} to `doc` once, unless a `<style data-zodal-labelled>` is already there. */
export function installLabelledStyles(doc: Document = document): void {
  if (styled.has(doc)) return;
  styled.add(doc);
  if (doc.querySelector('style[data-zodal-labelled]')) return;
  (doc.head ?? doc.documentElement).appendChild(el('style', { 'data-zodal-labelled': '' }, LABELLED_CSS));
}
