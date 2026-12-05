import { useEffect, useState } from 'react';

/** Three 36 px rows: the request goes out as the placeholders' room comes into view. */
const NEAR_END_PX = 108;

/** Calls `load` when the element the returned ref is put on nears the end of the box it scrolls in:
 *  the `Scroller`'s viewport around it, else the window. Observed afresh for each `count`, so a page
 *  that lands and still leaves the end in view asks for the next. A ref that is state, not an object,
 *  so an element mounted after the hook (the table's box waits behind its placeholder) is observed. */
export function useNearEnd(load: (() => void) | undefined, count: number) {
  const [end, setEnd] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    // Feature-detected, as LegalDocument does: jsdom has none.
    if (end === null || load === undefined || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) load();
      },
      {
        root: end.closest('[data-radix-scroll-area-viewport]'),
        rootMargin: `0px 0px ${NEAR_END_PX}px 0px`,
      },
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, [end, load, count]);
  return setEnd;
}
