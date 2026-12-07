import { useQueryClient, type Query, type QueryCache, type QueryKey } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

// THE FIRST-PAINT LOADING STATE. A read that answers soon shows nothing, since a placeholder
// flashed for that long reads as the app being slower than it is (Primer's loading patterns), and
// one that does not shows its boxes once it has been out a while. Once shown they stay for a time
// of their own, so their fade-in always completes, as React holds a Suspense fallback before it
// reveals content.
export const PLACEHOLDER_AFTER_MS = 300;
export const PLACEHOLDER_HOLD_MS = 300;

// When each read began, kept by the read, not a screen, so a screen come back to resumes its delay.
// Query-core dispatches `fetch` once per read; one answered or idle is never asked: none is stale.
const began = new WeakMap<Query, number>();

/** Times every read `cache` starts. Once, for the app's client. */
export function timeReads(cache: QueryCache): () => void {
  return cache.subscribe((event) => {
    if (event.type === 'updated' && event.action.type === 'fetch')
      began.set(event.query, Date.now());
  });
}

/** When the earliest of `reads` still out with nothing in hand began, if one is. */
function readBegan(cache: QueryCache, reads: readonly QueryKey[]): number | undefined {
  let at: number | undefined;
  for (const queryKey of reads) {
    const query = cache.find({ queryKey, exact: true });
    if (!query || query.state.data !== undefined || query.state.fetchStatus === 'idle') continue;
    const start = began.get(query);
    if (start !== undefined && (at === undefined || start < at)) at = start;
  }
  return at;
}

/** Whether the placeholders show for a read that is `pending`: not before it has been out for
 *  `PLACEHOLDER_AFTER_MS`, counted from `start()` when it knows when the read began, and, once
 *  shown, not for less than `PLACEHOLDER_HOLD_MS`. */
export function usePlaceholder(pending: boolean, start?: () => number | undefined): boolean {
  const [shown, setShown] = useState(false);
  const shownAt = useRef(0);
  // Where a read with no known start counts from: when this screen first waited on it.
  const waitingSince = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (pending) {
      if (shown) return;
      waitingSince.current ??= Date.now();
      const since = start?.() ?? waitingSince.current;
      const timer = setTimeout(
        () => {
          shownAt.current = Date.now();
          setShown(true);
        },
        Math.max(0, since + PLACEHOLDER_AFTER_MS - Date.now()),
      );
      return () => clearTimeout(timer);
    }
    waitingSince.current = undefined;
    if (!shown) return;
    const wait = Math.max(0, shownAt.current + PLACEHOLDER_HOLD_MS - Date.now());
    const timer = setTimeout(() => setShown(false), wait);
    return () => clearTimeout(timer);
  }, [pending, shown, start]);
  return shown;
}

// The status line outside the busy screen speaks while any placeholder waits: a count, since the
// view and a wide read can each hold one.
let waiting = 0;
const listeners = new Set<() => void>();
const notify = () => {
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Registers a placeholder as waiting for as long as `active`. */
export function useAnnounce(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    waiting += 1;
    notify();
    return () => {
      waiting -= 1;
      notify();
    };
  }, [active]);
}

/** Whether the placeholders show for a read that is `pending`, the queries in `reads`, and the
 *  status line says so. */
export function useHold(pending: boolean, reads: readonly QueryKey[]): boolean {
  const cache = useQueryClient().getQueryCache();
  // Asked when the wait starts or `reads` changes: a read the same key restarts mid-wait keeps the
  // first one's start, as a screen's own clock did.
  const start = useCallback(() => readBegan(cache, reads), [cache, reads]);
  const shown = usePlaceholder(pending, start);
  useAnnounce(shown && pending);
  return shown;
}

/** Whether any placeholder is waiting on its read. */
export function useLoadingAnnounced(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => waiting > 0,
    () => false,
  );
}
