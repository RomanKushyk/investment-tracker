import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';

import { exit } from './route-exit';
import { useScreenEntry } from './screen-entry';

/** Plays the box's exit as it unmounts, while it is still laid out (`route-exit.ts`). */
function useExit(box: RefObject<HTMLElement | null>, screen: boolean) {
  useLayoutEffect(() => {
    const el = box.current;
    return () => {
      if (el) exit(el, screen);
    };
  }, [box, screen]);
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
