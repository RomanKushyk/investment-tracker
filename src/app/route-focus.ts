import { createContext, useContext, useEffect, useRef, type RefObject } from 'react';

/** Whether the document is past its load: `RouteChanges` keeps it, the shell reads it. */
export const LoadOver = createContext<RefObject<boolean>>({ current: false });

/** The screen's title, `main`'s one `<h1>`; never a leaving screen's copy (`route-exit.ts`). */
const TITLE = 'h1:not([data-exit-copy] h1)';

/** Focuses the screen's title without scrolling to it. */
const focusTitle = (main: HTMLElement | null) =>
  main?.querySelector<HTMLElement>(TITLE)?.focus({ preventScroll: true });

/**
 * A route change past the load moves focus to the new title, and a late one takes it on arrival
 * (*Interaction rules*). `deferred` leaves the move to the caller, which calls the returned arm.
 */
export function useRouteFocus(
  main: RefObject<HTMLElement | null>,
  pathname: string,
  deferred: boolean,
): () => void {
  const loadOver = useContext(LoadOver);
  // Armed: where focus stood when the route changed, the link pressed, which the title may take over.
  const armed = useRef<{ held: Element | null } | null>(null);
  // Watching only while armed: a removed focused node drops focus to `body` with no event (HTML,
  // focus fixup), so the title's arrival is watched, not the loss.
  const watch = useRef<MutationObserver | null>(null);
  function disarm() {
    armed.current = null;
    watch.current?.disconnect();
  }
  function arm() {
    const active = document.activeElement;
    // A focus the arriving screen placed, in its content or a dialog it opened, stands.
    if (active && active !== document.body) {
      if (
        main.current?.contains(active) ||
        active.closest('[role="dialog"], [role="alertdialog"]')
      ) {
        return;
      }
    }
    const root = main.current;
    if (!root) return;
    armed.current = { held: active };
    focusTitle(root);
    watch.current ??= new MutationObserver(() => {
      const now = document.activeElement;
      if (now === null || now === document.body || now === armed.current?.held) focusTitle(root);
    });
    watch.current.observe(root, { childList: true, subtree: true });
  }

  // Compared, not counted, so StrictMode's second mount run is not a route change.
  const last = useRef<string | null>(null);
  useEffect(() => {
    const changed = last.current !== pathname;
    last.current = pathname;
    if (!changed || !loadOver.current) return;
    disarm();
    if (!deferred) arm();
  });

  // The person's own move ends it: a focus elsewhere, or a press. The cleanup pauses the watch and
  // the set-up resumes it, so StrictMode's simulated unmount keeps an armed watch.
  useEffect(() => {
    const root = main.current;
    if (armed.current && root) watch.current?.observe(root, { childList: true, subtree: true });
    const onFocusIn = (event: FocusEvent) => {
      if (armed.current && event.target !== root?.querySelector(TITLE)) disarm();
    };
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('pointerdown', disarm);
    return () => {
      watch.current?.disconnect();
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('pointerdown', disarm);
    };
  }, [main]);

  return arm;
}
