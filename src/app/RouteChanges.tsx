import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { NavigationType, useLocation, useNavigationType } from 'react-router';

import { LoadOver } from './route-focus';

/** The load, which moves no focus: the first entry, and a redirect that replaces it before the
 *  person presses or types here, as `/` sends a super-admin on (*Interaction rules*). */
export function RouteChanges({ children }: { children: ReactNode }) {
  const { key } = useLocation();
  const type = useNavigationType();
  const over = useRef(false);
  const first = useRef(key);
  // Counted here, not by `navigator.userActivation`, which Chrome reports set on a fresh load.
  const acted = useRef(false);
  useEffect(() => {
    const act = () => void (acted.current = true);
    window.addEventListener('pointerdown', act, { capture: true, once: true });
    window.addEventListener('keydown', act, { capture: true, once: true });
    return () => {
      window.removeEventListener('pointerdown', act, { capture: true });
      window.removeEventListener('keydown', act, { capture: true });
    };
  }, []);
  // A layout effect, so the shell's focus effects of the same commit read it already.
  useLayoutEffect(() => {
    if (over.current || key === first.current) return;
    if (type === NavigationType.Replace && !acted.current) {
      first.current = key;
    } else over.current = true;
  }, [key, type]);
  return <LoadOver value={over}>{children}</LoadOver>;
}
