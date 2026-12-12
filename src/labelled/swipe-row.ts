/**
 * A list row that swipes: the DOM around the swipe state machine of `@zodal/ui/logic`.
 *
 * `createSwipeRow(content, options)` wraps a row's content. A short swipe latches the row open on
 * the side's buttons; a swipe across most of the row arms the side's primary action and releasing
 * runs it; dragging back cancels. It is built on Pointer Events with `touch-action: pan-y`, so
 * the page still scrolls vertically and the row never becomes a scroller of its own.
 *
 * Swipe is a shortcut, never the only path (WCAG 2.5.1, 2.5.7): give every row a visible menu
 * button that reaches the same actions (`createLabelledRows` adds one). The revealed buttons are
 * `inert` until the row is open, so they are not in the tab order of a closed row. By default
 * only touch and pen swipe; a mouse drag is left to text selection (`mouse: true` opts in).
 */

import {
  SWIPE_IDLE,
  resolveSwipeSettings,
  swipeCancel,
  swipeClose,
  swipeEnd,
  swipeMove,
  swipeOpen,
  swipeStart,
  type SwipeGeometry,
  type SwipeSettings,
  type SwipeSide,
  type SwipeState,
} from '@zodal/ui/logic';
import { el } from '../dom.js';
import { installLabelledStyles } from './styles.js';

/** One button a swipe reveals. */
export interface SwipeRowAction {
  /** Unique on its side. */
  id: string;
  /** The visible text, one word where possible. */
  name: string;
  /** An icon name, resolved by `icons`. */
  icon?: string;
  /** `more` marks the button that opens the row's menu; styling only. */
  kind?: string;
  /** True on the one action a full swipe runs. It is drawn at the row's outer edge. */
  primary?: boolean;
}

/** How an action was reached. */
export type SwipeVia = 'button' | 'full-swipe';

export interface SwipeRowOptions {
  /** Buttons revealed by swiping toward the end of the line (in left-to-right text: to the right). */
  leading?: SwipeRowAction[];
  /** Buttons revealed by swiping toward the start of the line. */
  trailing?: SwipeRowAction[];
  /** Run an action. Called on a button press and on a full swipe. */
  onAction: (action: SwipeRowAction, via: SwipeVia, side: SwipeSide) => void;
  /** Does a full swipe run the side's primary action? Default: yes, where the side has one. */
  fullSwipe?: boolean | { leading?: boolean; trailing?: boolean };
  /** The gesture's numbers; see `DEFAULT_SWIPE_SETTINGS`. */
  settings?: Partial<SwipeSettings>;
  /** Let a mouse drag swipe too. Default false: a mouse uses the row's menu, and can select text. */
  mouse?: boolean;
  /** Resolve an icon name to a node (an inline SVG). Default: no icons, text only. */
  icons?: (name: string) => Node | string | undefined;
  /** Called when the row latches open or closes. */
  onOpenChange?: (side: SwipeSide | null) => void;
}

export interface SwipeRowHandle {
  /** The wrapper to put in the list. */
  element: HTMLElement;
  /** The moving part, holding the content passed in. */
  content: HTMLElement;
  /** Latch the row open on a side (no gesture). */
  open(side: SwipeSide): void;
  close(): void;
  openSide(): SwipeSide | null;
  /** Replace a side's buttons (after the row's state changed). */
  setActions(actions: { leading?: SwipeRowAction[]; trailing?: SwipeRowAction[] }): void;
  /** Remove every listener. */
  destroy(): void;
}

/** The row open in each document: opening another closes it. */
const openRows = new WeakMap<Document, SwipeRowHandle>();
const watched = new WeakSet<Document>();

function watchDocument(doc: Document): void {
  if (watched.has(doc)) return;
  watched.add(doc);
  const closeUnless = (target: EventTarget | null) => {
    const open = openRows.get(doc);
    if (open && !(target instanceof Node && open.element.contains(target))) open.close();
  };
  doc.addEventListener('pointerdown', (e) => closeUnless(e.target), true);
  doc.addEventListener('focusin', (e) => closeUnless(e.target), true);
  doc.addEventListener('scroll', () => openRows.get(doc)?.close(), { capture: true, passive: true });
  doc.addEventListener('keydown', (e) => { if (e.key === 'Escape') openRows.get(doc)?.close(); });
}

/** A press that starts on one of these is theirs: the row does not follow it. Mark anything else with `data-no-swipe`. */
const NO_SWIPE = 'input, textarea, select, audio, video, [role="slider"], [contenteditable], [data-no-swipe]';

/** How long after a drag's release its click is still swallowed. */
const CLICK_SWALLOW_MS = 350;

/** Close the row that is latched open in this document, if any (before a host redraws its list). */
export function closeOpenSwipeRow(doc: Document = document): void {
  openRows.get(doc)?.close();
}

export function createSwipeRow(content: HTMLElement, options: SwipeRowOptions): SwipeRowHandle {
  const doc = content.ownerDocument;
  installLabelledStyles(doc);
  watchDocument(doc);
  const settings = resolveSwipeSettings(options.settings);
  let actions = { leading: options.leading ?? [], trailing: options.trailing ?? [] };

  const bars: Record<SwipeSide, HTMLElement> = {
    leading: el('div', { class: 'zodal-swipe-actions', 'data-side': 'leading', inert: '' }),
    trailing: el('div', { class: 'zodal-swipe-actions', 'data-side': 'trailing', inert: '' }),
  };
  const moving = el('div', { class: 'zodal-swipe-content' }, content);
  const root = el('div', { class: 'zodal-swipe' }, bars.leading, bars.trailing, moving);

  let state: SwipeState = SWIPE_IDLE;
  let geometry: SwipeGeometry = { rowWidth: 0, leadingWidth: 0, trailingWidth: 0 };
  let pointer: number | null = null;
  let swallowClick = false;

  function drawActions(side: SwipeSide): void {
    bars[side].replaceChildren(...actions[side].map((action) => {
      const icon = action.icon !== undefined ? options.icons?.(action.icon) : undefined;
      return el('button', {
        type: 'button',
        class: 'zodal-swipe-action',
        'data-action': action.id,
        'data-kind': action.kind,
        'data-primary': action.primary ? '' : undefined,
        onClick: (e: Event) => {
          e.stopPropagation();
          handle.close();
          options.onAction(action, 'button', side);
        },
      }, icon ?? null, el('span', null, action.name));
    }));
  }

  function fullSwipeOf(side: SwipeSide): boolean {
    const wanted = typeof options.fullSwipe === 'object' ? options.fullSwipe[side] : options.fullSwipe;
    return wanted !== false && actions[side].some((a) => a.primary);
  }

  function measure(): SwipeGeometry {
    root.style.removeProperty('--zodal-swipe-reveal');
    const view = doc.defaultView;
    return {
      rowWidth: root.getBoundingClientRect().width,
      leadingWidth: actions.leading.length > 0 ? bars.leading.getBoundingClientRect().width : 0,
      trailingWidth: actions.trailing.length > 0 ? bars.trailing.getBoundingClientRect().width : 0,
      fullSwipe: { leading: fullSwipeOf('leading'), trailing: fullSwipeOf('trailing') },
      viewportWidth: view?.innerWidth,
      rtl: view ? view.getComputedStyle(root).direction === 'rtl' : false,
    };
  }

  function draw(): void {
    const physical = state.offset * (geometry.rtl ? -1 : 1);
    root.style.setProperty('--zodal-swipe-x', `${physical}px`);
    root.style.setProperty('--zodal-swipe-reveal', `${Math.abs(state.offset)}px`);
    const open = state.phase === 'open' ? state.side : null;
    setFlag('data-open', open);
    setFlag('data-dragging', state.phase === 'dragging' ? (state.side ?? 'none') : null);
    setFlag('data-armed', state.armed ? state.side : null);
    for (const side of ['leading', 'trailing'] as const) {
      const usable = open === side;
      bars[side].toggleAttribute('inert', !usable);
      if (usable) bars[side].removeAttribute('aria-hidden'); else bars[side].setAttribute('aria-hidden', 'true');
    }
  }

  function setFlag(name: string, value: string | null): void {
    if (value === null) root.removeAttribute(name); else root.setAttribute(name, value);
  }

  function settle(next: SwipeState): void {
    const before = state.phase === 'open' ? state.side : null;
    state = next;
    draw();
    const after = state.phase === 'open' ? state.side : null;
    if (after) {
      const other = openRows.get(doc);
      if (other && other !== handle) other.close();
      openRows.set(doc, handle);
    } else if (openRows.get(doc) === handle) {
      openRows.delete(doc);
    }
    if (before !== after) options.onOpenChange?.(after);
  }

  function onDown(e: PointerEvent): void {
    // A new press is a new gesture: only the click that follows a drag's own release is swallowed.
    swallowClick = false;
    if (pointer !== null || e.button !== 0 || e.isPrimary === false) return;
    if (e.pointerType === 'mouse' && !options.mouse) return;
    const target = e.target as Element | null;
    if (target?.closest?.('.zodal-swipe-actions') || target?.closest?.(NO_SWIPE)) return;
    geometry = measure();
    const started = swipeStart(state, { x: e.clientX, y: e.clientY, t: e.timeStamp }, geometry, settings);
    if (started.phase !== 'pending') return;
    pointer = e.pointerId;
    state = started;
    follow(true);
  }

  /**
   * While a press is being followed, its moves and its end are heard on the document: a release
   * outside the row (before the row captured the pointer) must still end the gesture.
   */
  function follow(on: boolean): void {
    const change = on ? doc.addEventListener.bind(doc) : doc.removeEventListener.bind(doc);
    change('pointermove', onMove as EventListener, true);
    change('pointerup', onUp as EventListener, true);
    change('pointercancel', onCancel as EventListener, true);
  }

  function onMove(e: PointerEvent): void {
    if (e.pointerId !== pointer) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) { onCancel(e); return; } // the button came up where nothing heard it
    const was = state.phase;
    state = swipeMove(state, { x: e.clientX, y: e.clientY, t: e.timeStamp }, geometry, settings);
    if (state.phase === 'dragging') {
      if (was !== 'dragging') {
        try { root.setPointerCapture?.(e.pointerId); } catch { /* the pointer is already gone */ }
      }
      draw();
    }
  }

  function onUp(e: PointerEvent): void {
    if (e.pointerId !== pointer) return;
    pointer = null;
    follow(false);
    const dragged = state.phase === 'dragging';
    const wasOpen = state.restOffset !== 0;
    const end = swipeEnd(state, geometry, settings, e.timeStamp);
    if (dragged) armClickSwallow();
    if (end.outcome === 'tap' && wasOpen) {
      // A tap on an open row closes it and does nothing else.
      armClickSwallow();
      settle(swipeClose());
      return;
    }
    settle(end.state);
    if (end.outcome === 'commit' && end.side) {
      const primary = actions[end.side].find((a) => a.primary);
      if (primary) options.onAction(primary, 'full-swipe', end.side);
    }
  }

  /**
   * The row lost the pointer it had captured (the page was hidden, another element took it): the
   * gesture is over. Only the row's own loss counts. A touch is captured by the element pressed
   * from the start, and that element is told it lost the pointer the moment the row takes it.
   */
  function onLostCapture(e: PointerEvent): void {
    if (e.target === root) onCancel(e);
  }

  function onCancel(e: PointerEvent): void {
    if (e.pointerId !== pointer) return;
    pointer = null;
    follow(false);
    settle(swipeCancel(state));
  }

  /**
   * The click a browser sends after a drag or a closing tap must not reach the row. It comes
   * with no press in between, so the next press ends the wait: a quick tap on a revealed button
   * right after the swipe is a tap.
   */
  function armClickSwallow(): void {
    swallowClick = true;
    setTimeout(() => { swallowClick = false; }, CLICK_SWALLOW_MS);
  }
  function onClickCapture(e: Event): void {
    if (!swallowClick) return;
    swallowClick = false;
    e.preventDefault();
    e.stopPropagation();
  }

  root.addEventListener('pointerdown', onDown);
  root.addEventListener('lostpointercapture', onLostCapture);
  root.addEventListener('click', onClickCapture, true);

  const handle: SwipeRowHandle = {
    element: root,
    content: moving,
    open(side) {
      geometry = measure();
      settle(swipeOpen(side, geometry));
    },
    close() {
      if (state.phase !== 'idle') settle(swipeClose());
    },
    openSide: () => (state.phase === 'open' ? state.side : null),
    setActions(next) {
      actions = { leading: next.leading ?? actions.leading, trailing: next.trailing ?? actions.trailing };
      drawActions('leading');
      drawActions('trailing');
    },
    destroy() {
      root.removeEventListener('pointerdown', onDown);
      root.removeEventListener('lostpointercapture', onLostCapture);
      root.removeEventListener('click', onClickCapture, true);
      follow(false);
      pointer = null;
      if (openRows.get(doc) === handle) openRows.delete(doc);
    },
  };

  drawActions('leading');
  drawActions('trailing');
  draw();
  return handle;
}
