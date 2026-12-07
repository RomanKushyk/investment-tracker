// @vitest-environment jsdom
// REDUCED MOTION DRAWS EVERY CHART SETTLED (#663; `charts.md` § Signed › Anatomy, Motion;
// *Interaction rules*). recharts honours `prefers-reduced-motion` only through
// `isAnimationActive: 'auto'`; a bare `true` animates regardless.
import { act, cleanup, render } from '@testing-library/react';
import { cloneElement, type ReactElement } from 'react';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Asset } from '@quirenote/core/types';

const motion = { reduce: false };
vi.stubGlobal('matchMedia', (query: string) => ({
  get matches() {
    return query.includes('prefers-reduced-motion') && motion.reduce;
  },
  media: query,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
  onchange: null,
}));
// /yield's panel grid observes its box; jsdom has no observer.
vi.stubGlobal(
  'ResizeObserver',
  globalThis.ResizeObserver ??
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
);
afterAll(() => vi.unstubAllGlobals());

// jsdom lays nothing out, so the container hands its chart a fixed size instead of measuring one.
vi.mock('recharts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('recharts')>()),
  ResponsiveContainer: ({
    children,
  }: {
    children: ReactElement<{ width?: number; height?: number }>;
  }) => cloneElement(children, { width: 400, height: 200 }),
}));

const { BalancesArea } = await import('./BalancesArea');
const { AssetLine } = await import('./AssetLine');
const { AttributeChart } = await import('./AttributeChart');
const { CapitalArea } = await import('./CapitalArea');
const { PayoutsBars } = await import('./PayoutsBars');
const { SeasonalityBars } = await import('./SeasonalityBars');
const { YieldLines } = await import('./YieldLines');
const { YieldPanels } = await import('./YieldPanels');

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  motion.reduce = false;
});

const DATES = ['2026-01-05', '2026-02-05', '2026-03-05'];
const ASSETS = [
  { id: 'a1', name: 'Asset one', colorKey: 'c1' },
  { id: 'a2', name: 'Asset two', colorKey: 'c2' },
] as Asset[];

// Each chart at two data sets, so a data change is an update and not a mount.
const CHARTS: [string, (k: number) => ReactElement][] = [
  [
    'Balances',
    (k) => (
      <BalancesArea data={DATES.map((date, i) => ({ date, total: 100_000 + i * k * 1000 }))} />
    ),
  ],
  [
    'Capital (the hero)',
    (k) => <CapitalArea data={DATES.map((date, i) => ({ date, total: 100_000 + i * k * 1000 }))} />,
  ],
  [
    'An asset row’s line',
    (k) => (
      <AssetLine
        data={DATES.map((date, i) => ({ date, a1: 100_000 + i * k * 1000 }))}
        dataKey="a1"
        colorKey="c1"
      />
    ),
  ],
  [
    'Payouts',
    (k) => (
      <PayoutsBars
        data={['2026-01', '2026-02', '2026-03'].map((month, i) => ({
          month,
          dividends: 100 * k + i,
          coupons: 50 + i * k,
          total: 150 + i,
        }))}
      />
    ),
  ],
  [
    'Seasonality',
    (k) => (
      <SeasonalityBars
        data={[
          { day: 1, actual: 596 * k, actualLabel: '596 ₴' },
          {
            day: 5,
            actual: 1764,
            expected: 1240 * k,
            actualLabel: '1 764 ₴',
            expectedLabel: '1 240 ₴*',
          },
        ]}
      />
    ),
  ],
  [
    'Yield',
    (k) => <YieldLines data={DATES.map((date, i) => ({ date, a1: i * k }))} assets={[ASSETS[0]]} />,
  ],
  // «Атрибути»'s item: one asset's line over the other as context, its expected path dashed.
  [
    'Attribute item',
    (k) => (
      <AttributeChart
        series={DATES.map((date, i) => ({ date, a1: i * k, a2: -i * k }))}
        asset={
          {
            ...ASSETS[0],
            yieldType: 'capitalization',
            expectedPct: 10,
            firstPurchase: DATES[0],
          } as Asset
        }
        assets={ASSETS}
        transactions={[]}
        toMaturity={undefined}
      />
    ),
  ],
  // One panel per asset, each with the other as a context line.
  [
    'Yield panels',
    (k) => (
      <YieldPanels
        data={DATES.map((date, i) => ({ date, a1: i * k, a2: -i * k }))}
        assets={ASSETS}
      />
    ),
  ],
];

/** Everything the chart drew, as markup: a frame mid-animation differs from the settled one in a
 *  path, a bar's height or a line's dash. */
const frame = (container: HTMLElement) =>
  container.querySelector('svg.recharts-surface')?.innerHTML ?? '';
const settle = () => act(() => vi.advanceTimersByTime(2000));

describe.each(CHARTS)('%s', (_name, chart) => {
  it('animates when reduced motion is not set: the first frame is not the last', () => {
    const { container } = render(chart(1));
    const first = frame(container);
    settle();
    expect(first).not.toBe(frame(container));
  });

  it('is drawn settled on its first frame with reduced motion set', () => {
    motion.reduce = true;
    const { container } = render(chart(1));
    const first = frame(container);
    settle();
    expect(first).toBe(frame(container));
  });

  it('is drawn settled on a data change with reduced motion set', () => {
    motion.reduce = true;
    const { container, rerender } = render(chart(1));
    settle();
    rerender(chart(2));
    const first = frame(container);
    settle();
    expect(first).toBe(frame(container));
  });
});
