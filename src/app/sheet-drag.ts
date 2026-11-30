import { type DragEvent, type MouseEvent, type PointerEvent, type RefObject, useRef } from 'react';

// vaul 1.1.2's release rule and press slop (mobile-bar-and-sheet.md § Implementation amendment:
// the drag): past a quarter of the height, or faster than 0.4 px/ms, the sheet closes.
const CLOSE_SHARE = 0.25;
const CLOSE_SPEED = 0.4;
const SLOP = { touch: 10, other: 2 };
/** The spring back rides the sheet's rise (`--animate-sheet-in`); the kill-switch zeroes it. */
const BACK = '260ms var(--ease-soft)';

/** Whether a drag released `offset` below rest, `ms` after its press, closes a sheet `height` tall. */
export function releaseCloses(offset: number, ms: number, height: number) {
  return offset >= height * CLOSE_SHARE || (ms > 0 && offset / ms > CLOSE_SPEED);
}

/**
 * A press on the sheet starts no drag from a select, over selected text, inside a scrolled body, or
 * on a Scroller's bar. Not by pointer capture: a touch press is captured by its target implicitly.
 */
function mayDrag(target: Element, sheet: Element) {
  const selection = window.getSelection();
  if (selection?.toString() && sheet.contains(selection.anchorNode)) return false;
  for (let el: Element | null = target; el && el !== sheet; el = el.parentElement) {
    if (el.tagName === 'SELECT' || el.scrollTop > 0) return false;
    // The bar and its thumb sit beside the Scroller's viewport, not in it.
    if (
      !el.hasAttribute('data-radix-scroll-area-viewport') &&
      el.parentElement?.querySelector(':scope > [data-radix-scroll-area-viewport]')
    ) {
      return false;
    }
  }
  return true;
}

export interface SheetDrag {
  sheet: {
    onPointerDown: (e: PointerEvent<HTMLElement>) => void;
    onPointerMove: (e: PointerEvent<HTMLElement>) => void;
    onPointerUp: (e: PointerEvent<HTMLElement>) => void;
    onPointerCancel: (e: PointerEvent<HTMLElement>) => void;
    onClickCapture: (e: MouseEvent<HTMLElement>) => void;
    onDragStart: (e: DragEvent<HTMLElement>) => void;
  };
  scrim: RefObject<HTMLDivElement | null>;
}

interface Press {
  id: number;
  target: Element;
  x: number;
  y: number;
  at: number;
  height: number;
  state: 'pressed' | 'dragging' | 'ignored';
  offset: number;
}

/**
 * A drag down on an inset sheet: it follows the finger, never above rest, fades the scrim with the
 * distance, and on release closes by `releaseCloses` or springs back. Styles are written to the
 * nodes, so a move re-renders nothing.
 */
export function useSheetDrag(close: () => void): SheetDrag {
  const scrim = useRef<HTMLDivElement | null>(null);
  const press = useRef<Press | null>(null);
  // A drag may end in a click where it is released, a short touch drag included, and it is no tap.
  // That click comes with the release, so the swallow lasts one task; keyboard clicks carry `detail` 0.
  const swallowClick = useRef(false);

  function finish(e: PointerEvent<HTMLElement>, released: boolean) {
    const p = press.current;
    if (!p || e.pointerId !== p.id) return;
    press.current = null;
    if (p.state !== 'dragging') return;
    if (released) {
      swallowClick.current = true;
      setTimeout(() => (swallowClick.current = false));
    }
    if (released && releaseCloses(p.offset, performance.now() - p.at, p.height)) {
      // The offset stays: the leave runs on from where the finger let go.
      close();
      return;
    }
    const sheet = e.currentTarget;
    sheet.style.transition = `translate ${BACK}`;
    sheet.style.translate = '0px 0px';
    if (scrim.current) {
      scrim.current.style.transition = `opacity ${BACK}`;
      scrim.current.style.opacity = '';
    }
  }

  return {
    scrim,
    sheet: {
      onPointerDown(e) {
        if (!e.isPrimary || e.button !== 0) return;
        swallowClick.current = false;
        press.current = {
          id: e.pointerId,
          target: e.target as Element,
          x: e.clientX,
          y: e.clientY,
          at: performance.now(),
          height: e.currentTarget.getBoundingClientRect().height,
          state: 'pressed',
          offset: 0,
        };
      },
      onPointerMove(e) {
        const p = press.current;
        // Only the pointer that pressed drags; a second finger is no part of it.
        if (!p || e.pointerId !== p.id) return;
        // No button down is a hover: that press ended where the sheet did not see it (an Escape
        // mid-drag, a release outside).
        if (e.buttons === 0) {
          finish(e, false);
          return;
        }
        const dx = e.clientX - p.x;
        const dy = e.clientY - p.y;
        const sheet = e.currentTarget;
        if (p.state === 'pressed') {
          const slop = e.pointerType === 'touch' ? SLOP.touch : SLOP.other;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < slop) return;
          if (dy <= 0 || Math.abs(dx) > dy || !mayDrag(p.target, sheet)) {
            p.state = 'ignored';
            return;
          }
          p.state = 'dragging';
          sheet.setPointerCapture(e.pointerId);
          sheet.style.transition = 'none';
          if (scrim.current) scrim.current.style.transition = 'none';
        }
        if (p.state !== 'dragging') return;
        p.offset = Math.max(0, dy);
        sheet.style.translate = `0px ${p.offset}px`;
        if (scrim.current) scrim.current.style.opacity = String(1 - p.offset / p.height);
      },
      onPointerUp: (e) => finish(e, true),
      onPointerCancel: (e) => finish(e, false),
      onClickCapture(e) {
        if (!swallowClick.current || e.detail === 0) return;
        swallowClick.current = false;
        e.preventDefault();
        e.stopPropagation();
      },
      // A mouse on a row's link would start the browser's link drag, which cancels this one.
      onDragStart: (e) => e.preventDefault(),
    },
  };
}
