import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';

// A screen's entry (`motion.md` § Signed, E2 and A2): its blocks rise 8 px and fade in, 300 ms
// each on `ease-soft` (`index.css`), at 0 / 75 / 150 ms with further blocks on the third step.
const RISE: Keyframe[] = [
  { opacity: 0, transform: 'translateY(8px)' },
  { opacity: 1, transform: 'none' },
];
export const EASE_SOFT = 'cubic-bezier(0.22, 1, 0.36, 1)';
const STEP_MS = 75;
const LAST_STEP = 2;

/** When the last screen entered, so content arriving during its entry keeps to reading order. */
let enteredAt = -Infinity;

/** Plays the entry on `blocks`, in order, from `after` ms; under reduced motion they are simply
 *  there. `backwards` leaves no transform behind, which would hold anything `fixed` inside. */
export function enter(blocks: Element[], after = 0) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  blocks.forEach((block, i) =>
    block.animate(RISE, {
      duration: 300,
      easing: EASE_SOFT,
      delay: after + Math.min(i, LAST_STEP) * STEP_MS,
      fill: 'backwards',
    }),
  );
}

/** Enters the blocks of each new screen root `box` holds: a route change remounts the box, and
 *  content replaces the blank or the busy placeholder in it; a refetch keeps the root. */
export function useScreenEntry(box: RefObject<HTMLElement | null>) {
  // Kept across the effect's runs, so StrictMode's second run finds the root already entered.
  const entered = useRef<Element | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const play = () => {
      // A copy still fading from a press inside its fade is no root (`route-exit.ts`).
      const root = [...el.children].find((child) => !child.hasAttribute('data-exit-copy'));
      if (!root || root === entered.current || root.getAttribute('aria-busy') === 'true') return;
      entered.current = root;
      enteredAt = performance.now();
      enter([...root.children]);
    };
    play();
    // A mutation's callback runs before the next frame, so the blocks never paint at rest first.
    const watch = new MutationObserver(play);
    watch.observe(el, { childList: true });
    return () => watch.disconnect();
  }, [box]);
}

/** The boxes of content held on a read of its own, `held` while it is not drawn, each taking the
 *  returned ref: they enter in order when drawn, never before the screen's third step. */
export function useEnterOnArrival(
  held: boolean,
): (box: Element | null) => (() => void) | undefined {
  const boxes = useRef(new Set<Element>());
  const waited = useRef(false);
  useLayoutEffect(() => {
    if (held) {
      waited.current = true;
      return;
    }
    if (!waited.current) return;
    waited.current = false;
    // Mounted in document order, so the set is read in it.
    const drawn = [...boxes.current];
    if (drawn.length > 0) {
      enter(drawn, Math.max(0, enteredAt + LAST_STEP * STEP_MS - performance.now()));
    }
  }, [held]);
  return useCallback((box: Element | null) => {
    if (!box) return undefined;
    boxes.current.add(box);
    return () => void boxes.current.delete(box);
  }, []);
}
