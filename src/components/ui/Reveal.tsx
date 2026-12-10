import { useEffect, useState, type ReactNode } from 'react';

// Tailwind scans whole class names, so each signed duration is written out.
const DURATION = { 220: 'duration-220', 300: 'duration-300' } as const;

// The app's one conditional-group reveal. It folds its HEIGHT through a one-row grid between 0fr
// and 1fr, which needs no measuring, and clips only while it moves so a shown group's focus rings
// are not cut (`AccountFold`). A hide commits on a timer: `animationend` never reaches a throttled
// tab (*Interaction rules*). The group enters from `@starting-style`, so a re-show of a node still
// mounted starts from where it stands. A leaving group is `inert`: whoever hid it has already reset
// its values, and a press, focus or keystroke landing during the exit would undo that unseen.
export function Reveal({
  show,
  className,
  outerClassName = '',
  distance = 2,
  inMs = 300,
  outMs = 300,
  fold = true,
  children,
}: {
  show: boolean;
  className: string;
  /** On the fold's box. A parent's flex `gap` belongs to a zero-height item too, so the gap
   *  travels inside the fold: a negative margin here, the same margin back in `className`. */
  outerClassName?: string;
  /** Tailwind slide distance — `slide-in-from-top-{n}` and its symmetric exit,
   *  so 1 is half the travel of 2; 0 fades with no slide. */
  distance?: 0 | 1 | 2;
  inMs?: 220 | 300;
  outMs?: 220 | 300;
  /** False for a group that is a cell of its parent's grid, where a wrapper would break it: it
   *  fades and unmounts on the timer with no height. */
  fold?: boolean;
  children: ReactNode;
}) {
  const [present, setPresent] = useState(show);
  const [last, setLast] = useState(show);
  const [phase, setPhase] = useState<'shown' | 'in' | 'out'>('shown');
  // Sanctioned adjust-state-on-render: re-entering while (or after) the exit played must remount
  // the group in the same render pass.
  if (last !== show) {
    setLast(show);
    setPhase(show ? 'in' : 'out');
    if (show) setPresent(true);
  }

  useEffect(() => {
    if (phase === 'shown') return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const id = window.setTimeout(
      () => {
        if (phase === 'out') setPresent(false);
        setPhase('shown');
      },
      reduce ? 0 : phase === 'in' ? inMs : outMs,
    );
    return () => window.clearTimeout(id);
  }, [phase, inMs, outMs]);

  if (!show && !present) return null;
  const duration = DURATION[show ? inMs : outMs];
  const slide = {
    0: ['', ''],
    1: ['slide-in-from-top-1', 'slide-out-to-top-1'],
    2: ['slide-in-from-top-2', 'slide-out-to-top-2'],
  }[distance];
  const inner = (
    <div
      inert={!show || undefined}
      className={`${className} ${duration} ${
        show
          ? `animate-in fade-in ${slide[0]}`
          : `animate-out fill-mode-forwards fade-out ${slide[1]}`
      }`}
    >
      {children}
    </div>
  );
  if (!fold) return inner;
  return (
    // The column spelled out for the panel's reason: an implicit `auto` one grows to its content.
    <div
      className={`grid grid-cols-[minmax(0,1fr)] transition-[grid-template-rows] ease-soft ${duration} ${
        show ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
      } ${phase === 'in' ? 'starting:grid-rows-[0fr]' : ''} ${outerClassName}`}
    >
      <div className={`min-h-0 ${phase === 'shown' ? '' : 'overflow-hidden'}`}>{inner}</div>
    </div>
  );
}
