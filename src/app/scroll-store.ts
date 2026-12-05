import { useLayoutEffect, useState, type RefObject } from 'react';
import { NavigationType, useLocation, useNavigationType, type DataRouter } from 'react-router';

/** Where the shell's `ScrollRestoration` keeps its saved places. */
export const SCROLL_STORE = 'quirenote-scroll';

/** The place of each entry this document has left, and the one a reload kept, by the entry's key. */
const places = new Map<string, number>();

const entryKey = () => (window.history.state as { key?: unknown } | null)?.key;

/** Gives an entry that has no key one of its own, in the router's own format: it keys every such
 *  entry `default`, which each fresh load in a tab would share. */
export function keyThisEntry() {
  if (typeof entryKey() === 'string') return;
  window.history.replaceState(
    {
      ...(window.history.state as object | null),
      key: Math.random().toString(36).substring(2, 10),
    },
    '',
  );
}

/** Takes the reloaded entry's place out of the storage for `useHeldPlace`: the router would restore
 *  it as the shell mounts, before the screen has drawn, and the page would clamp it. */
export function holdReloadedPlace() {
  try {
    const key = entryKey();
    const kept = JSON.parse(sessionStorage.getItem(SCROLL_STORE) ?? '{}') as Record<
      string,
      unknown
    >;
    if (typeof key === 'string' && typeof kept[key] === 'number') places.set(key, kept[key]);
    sessionStorage.removeItem(SCROLL_STORE);
  } catch {
    // Storage refused, as in a locked-down private window: there is nothing saved to carry over.
  }
}

/** Records the place of every entry the router leaves, read before React commits the next one: the
 *  router's own places end with the `Layout` that held them, and with them the shell's edge. */
export function keepShellPlaces(router: Pick<DataRouter, 'state' | 'subscribe'>) {
  let at = router.state.location.key;
  return router.subscribe(({ location }) => {
    if (location.key === at) return;
    if (at !== 'default') places.set(at, window.scrollY);
    at = location.key;
  });
}

/** Brings back the place of an entry the shell mounts on by Back, Forward or a reload, once its
 *  screen has drawn, never onto the blank or the placeholder: the page would clamp it. A person who
 *  moves on before that keeps the top the push gives. */
export function useHeldPlace(main: RefObject<HTMLElement | null>) {
  const { key } = useLocation();
  const type = useNavigationType();
  // Read and not taken, so StrictMode's second initializer finds the place too.
  const [held] = useState(() =>
    type === NavigationType.Pop && key !== 'default' ? { key, top: places.get(key) } : undefined,
  );
  useLayoutEffect(() => {
    if (held?.top === undefined || held.key !== key) return;
    const { top } = held;
    const box = main.current?.querySelector('[data-screen]');
    if (!box) return;
    // Drawn when a root that is not the placeholder stands in the box, as `useScreenEntry` reads it.
    const restore = () => {
      const root = box.firstElementChild;
      if (!root || root.getAttribute('aria-busy') === 'true') return false;
      window.scrollTo({ top, behavior: 'instant' });
      return true;
    };
    if (restore()) return;
    const watch = new MutationObserver(() => {
      if (restore()) watch.disconnect();
    });
    watch.observe(box, { childList: true });
    return () => watch.disconnect();
  }, [held, key, main]);
}
