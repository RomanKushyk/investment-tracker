// @vitest-environment jsdom
// The «Атрибути» item's chart drawn (`attributes-chart.md` § Signed): a 22 px row naming its start
// and final value, a 120 px plot with two or three gridlines and three dates, a fund's dashed path,
// a running bond's run-on to a hollow end point with its value, and the no-line state.
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { cloneElement, createElement, type ReactElement } from 'react';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CHART, SERIES } from '@quirenote/core/colors';
import { makeFormat } from '@quirenote/core/money';
import type { Asset } from '@quirenote/core/types';
import { TEST_LEDGERS } from '@quirenote/core/view/test-ledgers';
import { seriesOf, viewOf, type AllTables } from '../../__fixtures__/stored-view';
import { uk } from '../../i18n/messages';

vi.stubGlobal('matchMedia', (query: string) => ({
  matches: query.includes('min-width'),
  media: query,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
  onchange: null,
}));
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
afterAll(() => vi.unstubAllGlobals());

// The container hands its chart a fixed size instead of measuring one.
vi.mock('recharts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('recharts')>()),
  ResponsiveContainer: ({
    children,
  }: {
    children: ReactElement<{ width?: number; height?: number }>;
  }) => cloneElement(children, { width: 300, height: 120 }),
}));

const { AttributeChart, ITEM_PLOT, ITEM_ROW } = await import('./AttributeChart');
const { pastLastPoint } = await import('./attribute-chart');

afterEach(cleanup);

const f = makeFormat('uk');
const at = uk.analytics.attributes;
const TODAY = '2026-07-28';
const SEED = TEST_LEDGERS.find((l) => l.name === 'seed')!.input as AllTables;

const withAsset = (id: string, patch: Partial<Asset>): AllTables => ({
  ...SEED,
  assets: SEED.assets.map((x) => (x.id === id ? { ...x, ...patch } : x)),
});

function draw(id: string, tables: AllTables = SEED) {
  const { series } = seriesOf(tables, 'all', TODAY);
  const { view, assets, transactions } = viewOf(tables, TODAY);
  const card = view.attributes.cards.find((c) => c.asset.id === id)!;
  const { container } = render(
    createElement(AttributeChart, {
      series,
      asset: card.asset,
      assets,
      transactions,
      toMaturity: card.kind === 'bond' ? card.toMaturity : undefined,
    }),
  );
  return { container, asset: card.asset };
}

// The app prints a no-break space before «%»; the expectations are written with a plain one.
const plain = (s: string | null) => (s ?? '').replace(/\u00a0/g, ' ');
const texts = (root: ParentNode, selector: string) =>
  [...root.querySelectorAll(selector)].map((t) => plain(t.textContent));
const dashed = (root: ParentNode) =>
  [...root.querySelectorAll('[stroke-dasharray="4 4"]')] as SVGElement[];

describe('the row', () => {
  it('names the stored first purchase with its year, and ends on the final value', () => {
    const { container, asset } = draw('ovdp8976');
    const row = container.querySelector<HTMLElement>('[data-attr-chart-row]')!;
    expect(row.style.height).toBe(`${ITEM_ROW}px`);
    expect(row.firstElementChild!.textContent).toBe(at.since(f.date(asset.firstPurchase)));
    expect(plain(row.querySelector('[data-attr-chart-value]')!.textContent)).toBe('+2,96 %');
    expect(row.querySelector('[data-attr-chart-value]')!.className).toContain('font-mono');
  });

  it('sits over the plot: its left edge is the y axis’s width', () => {
    const { container } = draw('reit');
    const row = container.querySelector<HTMLElement>('[data-attr-chart-row]')!;
    const labels = texts(container, '.recharts-yAxis-tick-labels text');
    expect(labels).toEqual(['0 %', '+5 %']);
    const widest = Math.max(...labels.map((l) => l!.length));
    expect(Number.parseInt(row.style.paddingLeft)).toBe(Math.ceil(widest * 11 * 0.6) + 12);
    expect(row.style.paddingRight).toBe('10px');
  });
});

describe('the plot', () => {
  it.each([
    ['reit', ['0 %', '+5 %'], ['03.02', '01.05', '27.07']],
    ['energy', ['0 %', '+2 %', '+4 %'], ['03.02', '30.04', '25.07']],
    ['ovdp8976', ['0 %', '+10 %'], ['05.02', '17.08', '25.02']],
    ['ovdp6475', ['0 %', '+5 %', '+10 %'], ['02.06', '29.11', '27.05']],
  ])('%s: gridlines %j, dates %j', (id, y, x) => {
    const { container } = draw(id);
    expect(container.querySelectorAll('.recharts-cartesian-grid-horizontal line').length).toBe(
      y.length,
    );
    expect(texts(container, '.recharts-yAxis-tick-labels text')).toEqual(y);
    expect(texts(container, '.recharts-xAxis-tick-labels text')).toEqual(x);
    expect(container.querySelector('.recharts-surface')!.getAttribute('height')).toBe(
      String(ITEM_PLOT),
    );
  });

  it('draws the own line in its colour at 2 px, and the others as 1 px `faint` context', () => {
    const { container, asset } = draw('ovdp6475');
    const strokes = [...container.querySelectorAll('.recharts-line-curve')].map((c) => [
      c.getAttribute('stroke'),
      c.getAttribute('stroke-width'),
    ]);
    expect(strokes).toContainEqual([SERIES[asset.colorKey].main, '2']);
    const context = strokes.filter(([s]) => s === CHART.faint);
    expect(context).toHaveLength(3);
    for (const [, w] of context) expect(w).toBe('1');
  });
});

describe('a running bond', () => {
  it('runs on, dashed at 45 %, to a hollow end point holding the reference’s value', () => {
    const { container, asset } = draw('ovdp8976');
    const [run, ...more] = dashed(container);
    expect(more).toHaveLength(0);
    expect(run.getAttribute('stroke')).toBe(SERIES[asset.colorKey].main);
    expect(run.getAttribute('stroke-opacity')).toBe('0.45');
    expect(run.getAttribute('stroke-width')).toBe('2');
    const ring = container.querySelector('circle[r="4"]')!;
    expect(ring.getAttribute('fill')).toBe(CHART.card);
    expect(ring.getAttribute('stroke')).toBe(SERIES[asset.colorKey].main);
    expect(ring.getAttribute('stroke-width')).toBe('2');
    const label = ring.nextElementSibling!;
    expect(plain(label.textContent)).toBe('+17,30 %');
    expect(label.getAttribute('text-anchor')).toBe('end');
    expect(label.getAttribute('class')).toContain('font-mono');
    // The run ends where the point stands: the plot's right edge, the maturity.
    expect(run.getAttribute('x2')).toBe(ring.getAttribute('cx'));
  });

  it('closes the axis on the maturity day with a `field-border` line, and draws no fund path', () => {
    const { container } = draw('ovdp6475');
    const vertical = [...container.querySelectorAll('.recharts-reference-line line')].filter(
      (l) => l.getAttribute('x1') === l.getAttribute('x2'),
    );
    expect(vertical).toHaveLength(1);
    expect(vertical[0].getAttribute('stroke')).toBe(CHART.fieldBorder);
    expect(vertical[0].getAttribute('stroke-width')).toBe('1');
    expect(dashed(container)).toHaveLength(1);
    expect(plain(container.querySelector('circle[r="4"]')!.nextElementSibling!.textContent)).toBe(
      '+14,95 %',
    );
  });

  it.each([
    ['matured', 'ovdp6475', { maturity: '2026-07-01' }],
    [
      'matured before its first purchase',
      'ovdp6475',
      { maturity: '2026-07-01', firstPurchase: '2026-07-10' },
    ],
    ['with no stored maturity', 'ovdp8976', { maturity: undefined }],
  ] as const)('%s draws neither the run-on nor the closing line', (_name, id, patch) => {
    const { container } = draw(id, withAsset(id, patch));
    expect(dashed(container)).toHaveLength(0);
    expect(container.querySelector('circle[r="4"]')).toBeNull();
    const vertical = [...container.querySelectorAll('.recharts-reference-line line')].filter(
      (l) => l.getAttribute('x1') === l.getAttribute('x2'),
    );
    expect(vertical).toHaveLength(0);
  });
});

describe('a fund', () => {
  it('draws its expected path dashed from the first day, and no end point', () => {
    const { container, asset } = draw('reit');
    const [path, ...more] = dashed(container);
    expect(more).toHaveLength(0);
    expect(path.getAttribute('stroke')).toBe(SERIES[asset.colorKey].main);
    expect(path.getAttribute('stroke-opacity')).toBe('0.45');
    expect(container.querySelector('circle[r="4"]')).toBeNull();
    // From 0 % on the first day: the zero line's own left end.
    const zero = [...container.querySelectorAll('.recharts-reference-line line')].find(
      (l) => l.getAttribute('stroke') === CHART.fieldBorder,
    )!;
    expect(path.getAttribute('x1')).toBe(zero.getAttribute('x1'));
    expect(path.getAttribute('y1')).toBe(zero.getAttribute('y1'));
  });
});

describe('an asset no snapshot prices', () => {
  it('keeps its row, reads «—» and says when the line starts, with no chart', () => {
    const tables = TEST_LEDGERS.find((l) => l.name === 'sold-and-unquoted')!.input as AllTables;
    const { container, asset } = draw('fresh', tables);
    const row = container.querySelector<HTMLElement>('[data-attr-chart-row]')!;
    expect(row.firstElementChild!.textContent).toBe(at.since(f.date(asset.firstPurchase)));
    expect(row.querySelector('[data-attr-chart-value]')!.textContent).toBe('—');
    expect(row.style.paddingLeft).toBe('0px');
    const empty = container.querySelector<HTMLElement>('[data-attr-chart-empty]')!;
    expect(empty.textContent).toBe(at.lineNotYet);
    expect(empty.style.height).toBe(`${ITEM_PLOT}px`);
    expect(empty.className).toContain('border-hairline');
    expect(container.querySelector('svg')).toBeNull();
  });
});

describe('nothing is read past the line’s last point', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  // jsdom reads the chart's box as the origin, so a client x is a plot x; recharts throttles a move.
  const hover = (container: HTMLElement, x: number) => {
    fireEvent.mouseMove(container.querySelector('.recharts-wrapper')!, { clientX: x, clientY: 60 });
    act(() => vi.advanceTimersByTime(100));
  };
  const read = (container: HTMLElement) => ({
    rows: [...container.querySelectorAll('[data-tooltip-row]')].map((r) => plain(r.textContent)),
    cursor: container.querySelector('.recharts-tooltip-cursor') !== null,
    dot: container.querySelector('.recharts-active-dot') !== null,
  });

  it('reads the line under the pointer, naming its own asset alone', () => {
    const { container } = draw('ovdp8976');
    hover(container, 100);
    const { rows, cursor } = read(container);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain('…8976');
    expect(cursor).toBe(true);
  });

  it('reads nothing once the pointer is past it, over the run-on toward maturity', () => {
    const { container } = draw('ovdp8976');
    hover(container, 100);
    expect(read(container).rows).toHaveLength(1);
    hover(container, 250);
    expect(read(container)).toEqual({ rows: [], cursor: false, dot: false });
    // And reads again when it comes back.
    hover(container, 100);
    expect(read(container).rows).toHaveLength(1);
  });

  it('gates a pointer more than half a pixel past it', () => {
    expect(pastLastPoint(100.4, 100)).toBe(false);
    expect(pastLastPoint(100.5, 100)).toBe(false);
    expect(pastLastPoint(100.6, 100)).toBe(true);
    expect(pastLastPoint(40, 100)).toBe(false);
  });
});
