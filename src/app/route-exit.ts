// The exit (`motion.md` § The exit as built; *Interaction rules*): a leaving screen or step stays
// where it stood as an inert copy that fades out, played from script so nothing freezes.

const FADE: Keyframe[] = [{ opacity: 1 }, { opacity: 0 }];
const TIMING: KeyframeAnimationOptions = { duration: 90, easing: 'cubic-bezier(0.4, 0, 1, 1)' };
/** What the page reads off a live screen: the new screen's box, a document's smooth scroll, a
 *  figure's paint (*Measurement*). */
const MARKS = ['data-screen', 'data-document', 'elementtiming'];

/** When the browser last animated a history move itself, as a swipe Back does; it lapses. */
let swipedAt = -Infinity;
const SWIPE_LAPSES_MS = 1000;

/** Before the router is created, so a popstate is read ahead of the router's own commit. */
export function listenForSwipes() {
  window.addEventListener(
    'popstate',
    (event: PopStateEvent & { hasUAVisualTransition?: boolean }) => {
      swipedAt = event.hasUAVisualTransition === true ? performance.now() : -Infinity;
    },
  );
  for (const type of ['click', 'keydown']) {
    window.addEventListener(type, () => void (swipedAt = -Infinity), { capture: true });
  }
}

/** Plays `box`'s exit from its unmount, copied there as it stands; it goes in once the box has left
 *  (`ScreenEntry` a screen, else a step, which plays nothing when its screen left with it). */
export function exit(box: HTMLElement, screen: boolean) {
  if (performance.now() - swipedAt < SWIPE_LAPSES_MS) {
    swipedAt = -Infinity;
    return;
  }
  // Hidden, the fade would never run and the copy would stay.
  if (
    document.visibilityState === 'hidden' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return;
  }
  const parent = box.parentElement;
  if (!parent) return;
  const at = box.getBoundingClientRect();
  const all = [box, ...box.querySelectorAll('*')];
  // A block still entering is copied as it stands, not at rest: the copy runs no animation.
  const moving = new Set(
    box.getAnimations({ subtree: true }).map((a) => (a.effect as KeyframeEffect | null)?.target),
  );
  const held = all.flatMap((el, i) => {
    const style = moving.has(el) ? getComputedStyle(el) : undefined;
    if (!style && !el.scrollTop && !el.scrollLeft) return [];
    const stood = style && { opacity: style.opacity, transform: style.transform };
    return [{ i, top: el.scrollTop, left: el.scrollLeft, stood }];
  });
  // Copied now: an effect's cleanup may prune the detached box before the copy goes in.
  const copy = box.cloneNode(true) as HTMLElement;
  queueMicrotask(() => {
    if (box.isConnected) return;
    const into = parent.isConnected
      ? parent
      : screen
        ? document.querySelector('[data-screen]')?.parentElement
        : undefined;
    if (!into) return;
    const nodes = [copy, ...copy.querySelectorAll<HTMLElement>('*')];
    for (const name of MARKS) for (const el of nodes) el.removeAttribute(name);
    for (const frame of copy.querySelectorAll('iframe')) {
      frame.removeAttribute('src');
      frame.style.visibility = 'hidden';
    }
    for (const { i, stood } of held) if (stood) Object.assign(nodes[i].style, stood);
    copy.inert = true;
    copy.setAttribute('aria-hidden', 'true');
    copy.setAttribute('data-exit-copy', '');
    Object.assign(copy.style, {
      position: 'fixed',
      margin: '0',
      top: '0',
      left: '0',
      width: `${at.width}px`,
      height: `${at.height}px`,
      pointerEvents: 'none',
    });
    // Beside the new box, so what the copy inherits and selects on, ids included, stays; the
    // shell's overlays stack above it, and lookups of the live screen skip it.
    into.append(copy);
    // `fixed` is placed against the nearest transformed or glass ancestor, so it is measured there.
    const placed = copy.getBoundingClientRect();
    copy.style.top = `${at.top - placed.top}px`;
    copy.style.left = `${at.left - placed.left}px`;
    // Never outside the box it stands in: a header scrolled back into view, a card that shrank.
    const edge = into.getBoundingClientRect();
    const cut = [
      edge.top - at.top,
      at.left + at.width - (edge.left + edge.width),
      at.top + at.height - (edge.top + edge.height),
      edge.left - at.left,
    ].map((side) => `${Math.max(0, side)}px`);
    if (cut.some((side) => side !== '0px')) copy.style.clipPath = `inset(${cut.join(' ')})`;
    for (const { i, top, left } of held)
      Object.assign(nodes[i], { scrollTop: top, scrollLeft: left });
    // A copy the box held from a press inside its own fade is not copied again.
    for (const old of copy.querySelectorAll('[data-exit-copy]')) old.remove();
    void copy
      .animate(FADE, TIMING)
      .finished.catch(() => {})
      .finally(() => copy.remove());
  });
}
