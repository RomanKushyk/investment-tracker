import { useEffect, useRef, useState } from 'react';

export interface Held<T> {
  key: string;
  item: T;
  leaving: boolean;
}

/** `items` in their own order, with what left `prev` kept leaving at its old index. Pure. */
export function holdLeaving<T>(
  prev: readonly Held<T>[],
  items: readonly T[],
  keyOf: (t: T) => string,
): Held<T>[] {
  const next: Held<T>[] = items.map((item) => ({ key: keyOf(item), item, leaving: false }));
  const kept = new Set(next.map((h) => h.key));
  prev.forEach((h, index) => {
    if (kept.has(h.key)) return;
    next.splice(Math.min(index, next.length), 0, { ...h, leaving: true });
  });
  return next;
}

/**
 * `items`, plus what just left them for `ms` (0 under reduced motion), so a card can play its
 * exit. `items` must keep its identity between renders that change nothing, or this loops.
 */
export function useHeldList<T>(
  items: readonly T[],
  keyOf: (t: T) => string,
  ms: number,
): Held<T>[] {
  const [held, setHeld] = useState(() => holdLeaving([], items, keyOf));
  const [seen, setSeen] = useState(items);
  // Settled during render, so the card is marked leaving in the render that removes it.
  const current = seen === items ? held : holdLeaving(held, items, keyOf);
  if (seen !== items) {
    setSeen(items);
    setHeld(current);
  }

  // One timer per leaving key, on a timer and never `animationend`, which a throttled tab never
  // fires (*Interaction rules*).
  const timers = useRef(new Map<string, number>());
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const h of held) {
      const timer = timers.current.get(h.key);
      if (h.leaving && timer === undefined) {
        timers.current.set(
          h.key,
          window.setTimeout(
            () => {
              timers.current.delete(h.key);
              setHeld((now) => now.filter((x) => !(x.key === h.key && x.leaving)));
            },
            reduce ? 0 : ms,
          ),
        );
      } else if (!h.leaving && timer !== undefined) {
        window.clearTimeout(timer);
        timers.current.delete(h.key);
      }
    }
  }, [held, ms]);
  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending.values()) window.clearTimeout(timer);
      pending.clear();
    };
  }, []);

  return current;
}
