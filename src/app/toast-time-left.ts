import { useEffect, useRef, type RefObject } from 'react';
import { toast, useSonner, type ToastT } from 'sonner';

// Sonner's own default; `AppToaster` sets no duration.
const LIFETIME = 4000;

/** A toast's timer as sonner runs it: `ran` is what it has run, `since` when it last began to run
 *  (null while sonner has it paused), `seen` the toast it was last read from, and `handed` that
 *  the update carrying the time left is still to come back. */
type Clock = { full: number; ran: number; since: number | null; seen: ToastT; handed: boolean };

const timed = (t: ToastT) => t.duration !== Infinity && t.type !== 'loading' && !t.promise;

/** Brings every clock to now, then runs it only while sonner's does: not on a hidden page, and not
 *  while the list is hovered, which sonner renders as `data-expanded` on each toast. */
function settle(clocks: Map<ToastT['id'], Clock>, toaster: HTMLElement | null) {
  const now = Date.now();
  const running =
    !document.hidden && !toaster?.querySelector('[data-sonner-toast][data-expanded="true"]');
  for (const c of clocks.values()) {
    if (c.since !== null) c.ran += now - c.since;
    c.since = running ? now : null;
  }
  return { now, running };
}

/** Starts the clock over on the time it has left, which is returned and goes out as the toast's
 *  duration; the update that carries it is answered by `handed`. */
function carry(c: Clock) {
  const left = Math.max(1, Math.round(c.full - c.ran));
  c.full = left;
  c.ran = 0;
  c.handed = true;
  return left;
}

/**
 * Sonner keys its list by position, so a toast moved to the top or back is mounted afresh and its
 * timer starts over. Each timed toast is handed the time it had left, counted as sonner counts it;
 * a toast with no timer is handed nothing. The ref goes on `<Toaster>`.
 */
export function useToastTimeLeft(position: string): RefObject<HTMLElement | null> {
  const { toasts } = useSonner();
  const toaster = useRef<HTMLElement>(null);
  const clocks = useRef(new Map<ToastT['id'], Clock>());
  const was = useRef(position);

  useEffect(() => {
    const onChange = () => settle(clocks.current, toaster.current);
    document.addEventListener('visibilitychange', onChange);
    const watch = new MutationObserver(onChange);
    if (toaster.current)
      watch.observe(toaster.current, {
        subtree: true,
        attributes: true,
        attributeFilter: ['data-expanded'],
      });
    return () => {
      document.removeEventListener('visibilitychange', onChange);
      watch.disconnect();
    };
  }, []);

  useEffect(() => {
    const { now, running } = settle(clocks.current, toaster.current);
    for (const t of toasts) {
      if (!timed(t)) {
        clocks.current.delete(t.id);
        continue;
      }
      const c = clocks.current.get(t.id);
      if (c?.seen === t) continue;
      if (c?.handed) {
        // The update this hook sent, coming back.
        c.seen = t;
        c.handed = false;
        continue;
      }
      // New, or raised again under its id, which sonner also starts over.
      clocks.current.set(t.id, {
        full: t.duration || LIFETIME,
        ran: 0,
        since: running ? now : null,
        seen: t,
        handed: false,
      });
    }
    for (const id of clocks.current.keys())
      if (!toasts.some((t) => t.id === id)) clocks.current.delete(id);
  }, [toasts]);

  useEffect(() => {
    // Not the first run, and not StrictMode's second.
    if (was.current === position) return;
    was.current = position;
    settle(clocks.current, toaster.current);
    const stored = new Map(
      toast
        .getToasts()
        .filter((t): t is ToastT => !('dismiss' in t))
        .map((t) => [t.id, t]),
    );
    for (const [id, c] of clocks.current) {
      const now = stored.get(id);
      if (!now) continue;
      // Read from the store, not from what `useSonner` last published: a toast held over a sheet
      // was just given no timer there (`toast-over-sheet.ts`), and a timer handed now would undo it.
      if (!timed(now)) {
        clocks.current.delete(id);
        continue;
      }
      const left = carry(c);
      toast.message(c.seen.title, { id, duration: left, dismissible: c.seen.dismissible });
    }
  }, [position]);

  return toaster;
}
