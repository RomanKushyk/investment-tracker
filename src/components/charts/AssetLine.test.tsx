// @vitest-environment jsdom
// An /overview asset row's word-sized line (shell.md § Page, H3; open-values-shell-controls.md
// item 9): axis-less, stroked in the asset's hue at 1.6 with no fill, its own range, and a gap on a
// day the series holds no value for it.
import { cleanup, render } from '@testing-library/react';
import { cloneElement, type ReactElement } from 'react';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import { SERIES } from '@quirenote/core/colors';
import type { AssetValuePoint } from '@quirenote/core/view/balances';

vi.stubGlobal('matchMedia', (query: string) => ({
  matches: query.includes('prefers-reduced-motion'),
  media: query,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
  onchange: null,
}));
afterAll(() => vi.unstubAllGlobals());

// jsdom lays nothing out, so the container hands its chart the signed md size: 96 × 22.
vi.mock('recharts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('recharts')>()),
  ResponsiveContainer: ({
    children,
  }: {
    children: ReactElement<{ width?: number; height?: number }>;
  }) => cloneElement(children, { width: 96, height: 22 }),
}));

const { AssetLine } = await import('./AssetLine');

afterEach(cleanup);

const ID = 'a1';
const DATES = ['2026-06-27', '2026-07-03', '2026-07-10', '2026-07-25'];
const series = (values: (number | undefined)[]): AssetValuePoint[] =>
  values.map((v, i): AssetValuePoint =>
    v === undefined ? { date: DATES[i] } : { date: DATES[i], [ID]: v },
  );
const curve = (container: HTMLElement) => container.querySelector('.recharts-line-curve');
/** Every y the curve's path names, control points included, in the 22 box. */
const ys = (container: HTMLElement) =>
  [
    ...curve(container)!
      .getAttribute('d')!
      .matchAll(/([\d.]+),([\d.]+)/g),
  ].map((m) => Number(m[2]));

describe('an asset row’s line', () => {
  it('is stroked in the asset’s hue at 1.6, with no fill', () => {
    const { container } = render(
      <AssetLine data={series([100, 120, 110, 130])} dataKey={ID} colorKey="energy" />,
    );
    const path = curve(container)!;
    expect(path.getAttribute('stroke')).toBe(SERIES.energy.main);
    expect(path.getAttribute('stroke-width')).toBe('1.6');
    expect(path.getAttribute('fill')).toBe('none');
    expect(container.querySelector('.recharts-area')).toBeNull();
  });

  it('spans its own range: the lowest value near the floor, the highest near the top', () => {
    const { container } = render(
      <AssetLine data={series([15_000, 15_400, 15_200, 15_846])} dataKey={ID} colorKey="reit" />,
    );
    const y = ys(container);
    expect(Math.max(...y)).toBeCloseTo(21, 0);
    expect(Math.min(...y)).toBeCloseTo(1, 0);
  });

  it('draws a flat series across the middle', () => {
    const { container } = render(
      <AssetLine data={series([4374, 4374, 4374, 4374])} dataKey={ID} colorKey="reit" />,
    );
    for (const y of ys(container)) expect(y).toBeCloseTo(11, 0);
  });

  it('breaks on a day without a value instead of dropping to 0', () => {
    const { container } = render(
      <AssetLine data={series([100, 120, undefined, 130])} dataKey={ID} colorKey="reit" />,
    );
    const d = curve(container)!.getAttribute('d')!;
    expect(d.match(/M/g)).toHaveLength(2);
  });

  it('draws a 0 as a point on the floor: an asset sold out ends there', () => {
    const { container } = render(
      <AssetLine data={series([100, 120, 130, 0])} dataKey={ID} colorKey="reit" />,
    );
    const d = curve(container)!.getAttribute('d')!;
    expect(d.match(/M/g)).toHaveLength(1);
    expect(Math.max(...ys(container))).toBeCloseTo(21, 0);
  });

  it('draws nothing while the asset has no point', () => {
    const { container } = render(
      <AssetLine data={series([undefined, undefined])} dataKey={ID} colorKey="reit" />,
    );
    expect(container.querySelector('svg')).toBeNull();
    const empty = render(<AssetLine data={[]} dataKey={ID} colorKey="reit" />);
    expect(empty.container.querySelector('svg')).toBeNull();
  });

  // One point is no line: under the round cap it would draw a stray dot.
  it('draws nothing from a single point', () => {
    const { container } = render(
      <AssetLine
        data={series([undefined, undefined, undefined, 4374])}
        dataKey={ID}
        colorKey="reit"
      />,
    );
    expect(container.querySelector('svg')).toBeNull();
  });

  it('is no stop for a keyboard: the row’s figures are printed beside it', () => {
    const { container } = render(
      <AssetLine data={series([100, 120, 110, 130])} dataKey={ID} colorKey="reit" />,
    );
    const svg = container.querySelector('svg.recharts-surface')!;
    expect(svg.getAttribute('tabindex')).toBeNull();
    expect(svg.getAttribute('role')).not.toBe('application');
  });
});
