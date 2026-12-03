// Wave 31 (`kpi-figure-fit.md` § Signed): /overview's four tile values share one role, the largest
// whose widest figure fits a tile; past `h3` the grid drops columns, and at each count the role is
// decided again from the top. Pure, so the decision is pinned without a layout engine.
import { createContext } from 'react';

export type TileRole = 'display-tile' | 'kpi' | 'h3';

/** The step the tiles' grid took, read by `KpiCard`'s tile; none keeps the shipped 30 (22 below md). */
export const TileStep = createContext<Exclude<TileRole, 'display-tile'> | undefined>(undefined);

export interface TileFit {
  role: TileRole;
  cols: number;
}

export function fitTiles({
  gridWidth,
  gap,
  inset,
  desktop,
  wide,
  widths,
}: {
  gridWidth: number;
  gap: number;
  /** The tile's horizontal padding, both sides: the figure's room is the content box. */
  inset: number;
  /** At and above md, where the tiles start at the display row's 30. */
  desktop: boolean;
  /** At and above xl, where the grid is four across. */
  wide: boolean;
  /** Each role's figure widths, the four figures drawn at that role. */
  widths: Record<TileRole, number[]>;
}): TileFit {
  const roles: TileRole[] = desktop ? ['display-tile', 'kpi', 'h3'] : ['kpi', 'h3'];
  const counts = wide ? [4, 2, 1] : [2, 1];
  for (const cols of counts) {
    const room = (gridWidth - gap * (cols - 1)) / cols - inset;
    const role = roles.find((r) => Math.max(...widths[r]) <= room);
    if (role) return { role, cols };
  }
  return { role: 'h3', cols: 1 };
}
