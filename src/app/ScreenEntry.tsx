import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';

import { exit } from './route-exit';
import { useScreenEntry } from './screen-entry';

/** Plays the box's exit as it unmounts, while it is still laid out (`route-exit.ts`); a box that
 *  does not `leaves` plays none. */
function useExit(box: RefObject<HTMLElement | null>, screen: boolean, leaves = true) {
  useLayoutEffect(() => {
    const el = box.current;
    return () => {
      if (el && leaves) exit(el, screen);
    };
  }, [box, screen, leaves]);
}

/** A route's box, keyed by route in each shell: its screen's blocks enter once per root it holds,
 *  and it leaves through the exit (*Interaction rules*). */
export function ScreenEntry({ className, children }: { className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useScreenEntry(box);
  useExit(box, true);
  return (
    <div ref={box} data-screen className={className}>
      {children}
    </div>
  );
}

/** A step inside a route, keyed by step: it leaves through the exit, and the box it is the root
 *  of raises the next one's blocks. */
export function StepBox({ className, children }: { className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useExit(box, false);
  return (
    <div ref={box} className={className}>
      {children}
    </div>
  );
}

/** A placeholder's box. Once `drawn`, it leaves through the exit when its content takes its place,
 *  as a step does (`motion.md` § Signed, A2); laid out unseen until then, it plays none. */
export function HeldBox({
  drawn = true,
  className,
  children,
}: {
  drawn?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  useExit(box, false, drawn);
  return (
    <div
      ref={box}
      aria-busy="true"
      className={drawn ? className : `invisible ${className ?? ''}`.trim()}
    >
      {children}
    </div>
  );
}

/** The entry for steps outside a route's box, as re-authentication's dialog holds them. */
export function StepEntry({ className, children }: { className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useScreenEntry(box);
  return (
    <div ref={box} className={className}>
      {children}
    </div>
  );
}
