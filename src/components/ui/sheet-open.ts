import { useSyncExternalStore } from 'react';

// HOW MANY SHEETS ARE UP, so the toaster can stand clear of them (notices-and-toasts.md
// § Placement). A count, because the date picker's sheet can open over a dialog's.
let open = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/** A ref callback for a sheet's Radix `Content`: counted while its `data-state` is `open`. Not
 *  while it is mounted: Radix keeps a closing sheet up through its exit, and a toast raised as it
 *  closes would enter at the top, then again at the bottom. */
export function holdSheet(el: HTMLElement | null) {
  if (!el) return;
  let held = false;
  const sync = () => {
    const now = el.getAttribute('data-state') === 'open';
    if (now === held) return;
    held = now;
    open += now ? 1 : -1;
    notify();
  };
  sync();
  const observer = new MutationObserver(sync);
  observer.observe(el, { attributes: true, attributeFilter: ['data-state'] });
  return () => {
    observer.disconnect();
    if (held) {
      held = false;
      open -= 1;
      notify();
    }
  };
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

const snapshot = () => open > 0;

/** `true` while any sheet is mounted. Whether it is drawn as a sheet is the caller's breakpoint. */
export function useSheetOpen(): boolean {
  return useSyncExternalStore(subscribe, snapshot, () => false);
}
