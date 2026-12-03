// Wave 31 (`kpi-figure-fit.md` § Signed): a value that will not fit steps the four tiles down a role
// together, and past `h3` the grid drops columns, the role re-decided from the top at each count.
// The widths are the browser's: Manrope, K2's unit at 70 %, the grids /overview lays out.
import { describe, expect, it } from 'vitest';

import { fitTiles, type TileRole } from './kpi-tile-fit';

type Widths = Record<TileRole, number[]>;
// The seed's four figures: +4 452,61 ₴ · +9 398,27 ₴ · 143 176 ₴ · 7,75 ₴.
const SEED: Widths = {
  'display-tile': [157.2, 157.2, 131.88, 79.7],
  kpi: [115.27, 115.27, 96.71, 58.44],
  h3: [89.07, 89.07, 74.73, 45.16],
};
// The issue's: +1 119 398,27 ₴ and −1 119 398,27 ₴ in the gain and the return.
const LONG: Widths = {
  'display-tile': [217.8, 216.79, 131.88, 79.7],
  kpi: [159.71, 158.98, 96.71, 58.44],
  h3: [123.42, 122.84, 74.73, 45.16],
};
// The grid's width at each window, and which halves of the breakpoints it sits in.
const AT = {
  1440: { gridWidth: 1080, desktop: true, wide: true },
  1280: { gridWidth: 920, desktop: true, wide: true },
  768: { gridWidth: 408, desktop: true, wide: false },
  360: { gridWidth: 336, desktop: false, wide: false },
  320: { gridWidth: 296, desktop: false, wide: false },
};
const fit = (at: keyof typeof AT, widths: Widths) =>
  fitTiles({ ...AT[at], gap: 14, inset: 34, widths });

describe('fitTiles', () => {
  it.each([
    [1440, 'display-tile', 4],
    [1280, 'display-tile', 4],
    [768, 'display-tile', 2],
    [360, 'kpi', 2],
  ] as const)('keeps the seed as shipped at %i: %s in %i columns', (at, role, cols) => {
    expect(fit(at, SEED)).toEqual({ role, cols });
  });

  it('steps the seed down to h3 at 320, where it already overflows kpi', () => {
    expect(fit(320, SEED)).toEqual({ role: 'h3', cols: 2 });
  });

  it.each([
    [1440, 'display-tile', 4],
    [1280, 'kpi', 4],
    [768, 'kpi', 2],
    [360, 'h3', 2],
  ] as const)(
    'steps seven digits to the largest role that fits at %i: %s in %i',
    (at, role, cols) => {
      expect(fit(at, LONG)).toEqual({ role, cols });
    },
  );

  it('drops to one column at 320 and decides the size again from the top, below md from kpi', () => {
    expect(fit(320, LONG)).toEqual({ role: 'kpi', cols: 1 });
  });

  it('drops columns only as far as it must: four to two before one', () => {
    // At 1080, a quarter holds 225,5 and a half 499.
    const wide = { 'display-tile': [600], kpi: [450], h3: [260] };
    expect(
      fitTiles({ gridWidth: 1080, gap: 14, inset: 34, desktop: true, wide: true, widths: wide }),
    ).toEqual({ role: 'kpi', cols: 2 });
  });

  it('ends at h3 in one column when nothing fits', () => {
    const huge = { 'display-tile': [900], kpi: [800], h3: [700] };
    expect(fit(360, huge)).toEqual({ role: 'h3', cols: 1 });
  });
});
