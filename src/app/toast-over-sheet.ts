import { useEffect, useLayoutEffect, useRef } from 'react';
import { toast, useSonner, type ToastT } from 'sonner';

// Only a success with nothing to press keeps sonner's 4 s over a sheet
// (notices-and-toasts.md § Wave 36).
const keepsTimer = (t: ToastT) => t.type === 'success' && t.action == null && t.cancel == null;

type Pressable = Pick<ToastT, 'action' | 'cancel'>;

/**
 * The keys the patch below leaves in sonner's history, which keeps a toast's last fields and
 * merges a raise under a known id onto them. A toast raised under a fixed id spreads this first,
 * so it starts from the toaster's own timer and close and no action, whatever stood before it.
 */
export const UNPATCHED_TOAST = {
  duration: undefined,
  closeButton: undefined,
  action: undefined,
  cancel: undefined,
} satisfies Pick<ToastT, 'duration' | 'closeButton' | 'action' | 'cancel'>;

/**
 * Over a sheet a toast carries no control and no timer, which a sheet's focus trap would leave
 * unreachable; when the last sheet closes, it gets its close and its own action back and stands
 * until used. Done through sonner's own update-by-id, which keeps the toast's type: the controls
 * are then gone from the DOM and the accessibility tree, not hidden.
 */
export function useToastsOverSheet(over: boolean): void {
  const { toasts } = useSonner();
  const held = useRef(new Map<ToastT['id'], Pressable>());
  useEffect(() => {
    // `getToasts` leaves out the dismissed, so no patch revives a toast on its way out; the ids
    // `useSonner` holds are this mount's, so none revives one from before it.
    const mine = new Set(toasts.map((t) => t.id));
    const active = toast
      .getToasts()
      .filter((t): t is ToastT => !('dismiss' in t) && mine.has(t.id));
    const ids = new Set(active.map((t) => t.id));
    for (const id of held.current.keys()) if (!ids.has(id)) held.current.delete(id);
    if (over) {
      for (const t of active) {
        const was = held.current.get(t.id);
        if (!was && keepsTimer(t)) continue;
        // Already patched: the patch itself publishes, and this run must not answer it.
        if (
          t.closeButton === false &&
          t.action == null &&
          t.cancel == null &&
          t.duration === Infinity
        )
          continue;
        held.current.set(t.id, {
          action: t.action ?? was?.action,
          cancel: t.cancel ?? was?.cancel,
        });
        toast.message(t.title, {
          id: t.id,
          closeButton: false,
          action: undefined,
          cancel: undefined,
          duration: Infinity,
        });
      }
      return;
    }
    for (const t of active) {
      const was = held.current.get(t.id);
      if (was) toast.message(t.title, { id: t.id, closeButton: true, ...was });
    }
    held.current.clear();
  }, [over, toasts]);
}

// Clear of the toaster's foot by 12 (notices-and-toasts.md § Wave 36).
const GAP = 12;

/**
 * Publishes `--toast-foot` on `<html>`: the toaster's lowest visible edge + 12 while a sheet is
 * open below md, `0px` when no toast stands. `index.css` turns it into `--toast-clear`, which a
 * sheet's cap reads, so its top follows the toast's foot at every frame and returns over the
 * sheet's out timing when the toast leaves.
 */
export function useToastClear(over: boolean): void {
  useLayoutEffect(() => {
    if (!over) return;
    const root = document.documentElement;
    // The first value is written at once, before the opening sheet's first paint.
    root.style.setProperty('--toast-return', '0ms');
    let last = NaN;
    let frame = 0;
    const tick = () => {
      let foot = 0;
      for (const el of document.querySelectorAll<HTMLElement>(
        '[data-sonner-toaster][data-y-position="top"] [data-sonner-toast]',
      )) {
        if (
          el.getAttribute('data-removed') === 'true' ||
          el.getAttribute('data-visible') === 'false'
        )
          continue;
        foot = Math.max(foot, el.getBoundingClientRect().bottom);
      }
      const clear = foot > 0 ? Math.ceil(foot) + GAP : 0;
      if (clear !== last) {
        // Up at once as a toast enters; back over the sheet's out timing as it leaves.
        root.style.setProperty('--toast-return', clear < last ? '220ms' : '0ms');
        root.style.setProperty('--toast-foot', `${clear}px`);
        last = clear;
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    // `--toast-foot` is left as it stands: a closing sheet keeps its top through its exit, and
    // the next open rewrites it before paint. Only the sheets read it.
    return () => cancelAnimationFrame(frame);
  }, [over]);
}
