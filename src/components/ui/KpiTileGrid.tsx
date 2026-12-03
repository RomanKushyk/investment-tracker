import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import type { MoneyPart } from '@quirenote/core/money';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { Amount } from './Amount';
import { fitTiles, TileStep, type TileRole } from './kpi-tile-fit';

const ROLES: TileRole[] = ['display-tile', 'kpi', 'h3'];
const ROLE_CLASS: Record<TileRole, string> = {
  'display-tile': 'text-display-tile',
  kpi: 'text-kpi',
  h3: 'text-h3',
};
// Tailwind's `xl`, where the grid goes four across.
const WIDE = '(min-width: 80rem)';

type Step = { role?: Exclude<TileRole, 'display-tile'>; cols?: number };

/** /overview's «Показники» grid (wave 31). `figures` are the tiles' FINAL values, never the tween's,
 *  so a count-up never flips the layout; an invisible ruler draws each at every role to measure. */
export function KpiTileGrid({
  figures,
  children,
}: {
  figures: MoneyPart[][];
  children: ReactNode;
}) {
  const desktop = useIsDesktop();
  const grid = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState<Step>({});
  const key = JSON.stringify(figures);

  useLayoutEffect(() => {
    const g = grid.current!;
    let live = true;
    const decide = () => {
      const gridWidth = g.getBoundingClientRect().width;
      // Laid out nowhere yet: the shipped grid stands.
      if (!live || !gridWidth) return;
      const widths = Object.fromEntries(
        ROLES.map((role) => [
          role,
          [...ruler.current!.querySelectorAll(`[data-role="${role}"]`)].map(
            (el) => el.getBoundingClientRect().width,
          ),
        ]),
      ) as Record<TileRole, number[]>;
      const tile = getComputedStyle(g.firstElementChild!);
      const wide = matchMedia(WIDE).matches;
      const fit = fitTiles({
        gridWidth,
        gap: parseFloat(getComputedStyle(g).columnGap),
        inset: parseFloat(tile.paddingLeft) + parseFloat(tile.paddingRight),
        desktop,
        wide,
        widths,
      });
      const next: Step = {
        role:
          fit.role === 'display-tile' || (!desktop && fit.role === 'kpi') ? undefined : fit.role,
        cols: fit.cols < (wide ? 4 : 2) ? fit.cols : undefined,
      };
      setStep((s) => (s.role === next.role && s.cols === next.cols ? s : next));
    };
    decide();
    // The window, the rail collapsing, and the fonts arriving all move what fits.
    const observer = new ResizeObserver(decide);
    observer.observe(g);
    const fonts = document.fonts as FontFaceSet | undefined;
    fonts?.addEventListener('loadingdone', decide);
    void fonts?.ready.then(decide);
    return () => {
      live = false;
      observer.disconnect();
      fonts?.removeEventListener('loadingdone', decide);
    };
  }, [key, desktop]);

  return (
    <>
      <div
        ref={grid}
        className="grid grid-cols-2 gap-3.5 xl:grid-cols-4"
        style={
          step.cols ? { gridTemplateColumns: `repeat(${step.cols}, minmax(0, 1fr))` } : undefined
        }
      >
        <TileStep value={step.role}>{children}</TileStep>
      </div>
      <div ref={ruler} aria-hidden="true" className="invisible absolute h-0 w-0 overflow-hidden">
        {ROLES.map((role) =>
          figures.map((parts, i) => (
            <div
              key={`${role}${i}`}
              data-role={role}
              className={`w-max font-display whitespace-nowrap ${ROLE_CLASS[role]}`}
              // K2's −.01em, as the tile draws it: `text-h3` carries no tracking of its own.
              style={
                role === 'h3' ? { letterSpacing: 'var(--text-kpi--letter-spacing)' } : undefined
              }
            >
              <Amount parts={parts} />
            </div>
          )),
        )}
      </div>
    </>
  );
}
