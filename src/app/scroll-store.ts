/** Where the shell's `ScrollRestoration` keeps its saved places. */
export const SCROLL_STORE = 'quirenote-scroll';

/** The places are this document's alone: the router keys a fresh load `default` and restores before
 *  the view renders, so a place carried over a reload is stale or clamped (its own issue). */
export function forgetScrollPlaces() {
  try {
    sessionStorage.removeItem(SCROLL_STORE);
  } catch {
    // Storage refused, as in a locked-down private window: there is nothing saved to carry over.
  }
}
