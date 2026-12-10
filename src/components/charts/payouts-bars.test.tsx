// @vitest-environment jsdom
// /payouts' stacked columns (`charts.md` § Signed › Forms, B1; wave 25 item 5,
// `open-values-charts-type.md` § Signed): dividends below coupons with a 2 px gap, ≤ 24 px wide,
// square at the baseline and 4 px round at the top of the stack, the month's whole total on the cap.
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { cloneElement, type ReactElement } from 'react';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { makeFormat } from '@quirenote/core/money';
import { TEST_LEDGERS } from '@quirenote/core/view/test-ledgers';
import { viewOf, type AllTables } from '../../__fixtures__/stored-view';
import { MONO_ADVANCE } from './anatomy';
import { clampLabelX } from './seasonality-labels';

// The language lives in a persisted store, which writes through on every change.
const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
const breakpoint = { wide: false };
vi.stubGlobal('matchMedia', (query: string) => ({
  get matches() {
    return query.includes('min-width') && breakpoint.wide;
  },
  media: query,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
  onchange: null,
}));
afterAll(() => vi.unstubAllGlobals());

// jsdom lays nothing out, so the container hands its chart a fixed size instead of measuring one.
const chart = { width: 400 };
vi.mock('recharts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('recharts')>()),
  ResponsiveContainer: ({
    children,
  }: {
    children: ReactElement<{ width?: number; height?: number }>;
  }) => cloneElement(children, { width: chart.width, height: 200 }),
}));

const { PayoutsBars } = await import('./PayoutsBars');
const { useSettings } = await import('../../state/settings');

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  breakpoint.wide = false;
  chart.width = 400;
  useSettings.setState({ language: 'uk' });
});

type Point = { month: string; dividends: number; coupons: number; total: number };
const point = (month: string, dividends: number, coupons: number): Point => ({
  month,
  dividends,
  coupons,
  total: dividends + coupons,
});

function settle(data: Point[]) {
  const r = render(<PayoutsBars data={data} />);
  act(() => vi.advanceTimersByTime(2000));
  return r;
}

// In column order: the dividend part labels a coupon-less month, so DOM order is by kind.
const caps = (container: HTMLElement) =>
  [...container.querySelectorAll<SVGTextElement>('text[data-payouts-cap]')].sort(
    (a, b) => Number(a.getAttribute('x')) - Number(b.getAttribute('x')),
  );
const spaced = (s: string | null) => (s ?? '').replace(/\s/g, ' ');
const tooltip = (container: HTMLElement) => ({
  label: container.querySelector('[data-tooltip-date]')?.textContent ?? null,
  values: [...container.querySelectorAll('[data-tooltip-value]')].map((v) => v.textContent),
});

const box = (el: Element) => ({
  x: Number(el.getAttribute('x')),
  y: Number(el.getAttribute('y')),
  width: Number(el.getAttribute('width')),
  height: Number(el.getAttribute('height')),
});

/** Each column's parts, by month index, read from the drawn rectangles. */
function column(container: HTMLElement, kind: 'dividend' | 'coupon') {
  return [
    ...container.querySelectorAll(
      `.recharts-bar-rectangle path[fill="var(--color-chart-payout-${kind})"]`,
    ),
  ];
}

/** The clip a part is drawn through: the stack's outline, one per column. */
function clipOf(container: HTMLElement, part: Element) {
  const url = part.closest('[clip-path]')?.getAttribute('clip-path') ?? '';
  const [, id] = url.match(/^url\(#(.+)\)$/) ?? [];
  expect(id, `the part is drawn through ${url || 'no clip'}`).toBeDefined();
  const path = [...container.querySelectorAll('clipPath')]
    .find((c) => c.id === id)
    ?.querySelector('path');
  expect(path, `no clip #${id}`).toBeDefined();
  return path!;
}

/** The arcs a path draws, as their radius and end point. */
function arcs(path: Element) {
  const d = path.getAttribute('d') ?? '';
  return [...d.matchAll(/A\s*([\d.]+),([\d.]+),0,0,\d,\s*([\d.]+),([\d.]+)/g)].map((m) => ({
    r: Number(m[1]),
    endY: Number(m[4]),
  }));
}

describe('the columns', () => {
  it('stack dividends at the bottom and coupons on top, with a 2 px gap between them', () => {
    const { container } = settle([point('2026-01', 300, 200), point('2026-02', 250, 150)]);
    const dividends = column(container, 'dividend');
    const coupons = column(container, 'coupon');
    expect(dividends).toHaveLength(2);
    expect(coupons).toHaveLength(2);
    for (let i = 0; i < 2; i++) {
      const d = box(dividends[i]);
      const c = box(coupons[i]);
      expect(c.y + c.height, 'coupons sit above dividends').toBeLessThan(d.y + d.height);
      expect(d.y - (c.y + c.height)).toBeCloseTo(2, 5);
      expect(d.x).toBe(c.x);
    }
  });

  // The gap is drawn only where the lower part has room for it, so no payout vanishes.
  it('keep a dividend part shorter than the gap visible, without the gap', () => {
    const { container } = settle([point('2026-01', 1, 2000)]);
    const [dividend] = column(container, 'dividend');
    const [coupon] = column(container, 'coupon');
    const d = box(dividend);
    expect(d.height).toBeGreaterThan(0);
    expect(d.height).toBeLessThan(2);
    expect(d.y).toBeCloseTo(box(coupon).y + box(coupon).height, 3);
  });

  it('are no wider than 24 px', () => {
    const { container } = settle([point('2026-01', 300, 200), point('2026-02', 250, 0)]);
    const parts = [...column(container, 'dividend'), ...column(container, 'coupon')];
    expect(parts.length).toBeGreaterThan(0);
    for (const p of parts) expect(box(p).width).toBeLessThanOrEqual(24);
  });

  it('round only the top of the stack, at 4 px, and keep the baseline square', () => {
    const { container } = settle([point('2026-01', 300, 200)]);
    const [dividend] = column(container, 'dividend');
    const [coupon] = column(container, 'coupon');
    // The parts themselves are square; the stack's clip carries the corners.
    expect(arcs(dividend)).toEqual([]);
    expect(arcs(coupon)).toEqual([]);
    const clip = clipOf(container, coupon);
    expect(clipOf(container, dividend)).toBe(clip);
    const outline = box(clip);
    expect(outline.y).toBeCloseTo(box(coupon).y, 5);
    expect(outline.y + outline.height).toBeCloseTo(box(dividend).y + box(dividend).height, 5);
    const top = arcs(clip);
    expect(top.map((a) => a.r)).toEqual([4, 4]);
    for (const a of top) expect(a.endY).toBeLessThanOrEqual(outline.y + 4);
  });

  it('round the top of whichever kind a one-kind month has', () => {
    const { container } = settle([point('2026-01', 300, 0), point('2026-02', 0, 200)]);
    const [dividend] = column(container, 'dividend');
    const [coupon] = column(container, 'coupon');
    expect(column(container, 'dividend')).toHaveLength(1);
    expect(column(container, 'coupon')).toHaveLength(1);
    for (const part of [dividend, coupon]) {
      const outline = box(clipOf(container, part));
      // Alone in its column, the part fills the stack: no gap cut from it.
      expect(outline.y).toBeCloseTo(box(part).y, 5);
      expect(outline.height).toBeCloseTo(box(part).height, 5);
      expect(arcs(clipOf(container, part)).map((a) => a.r)).toEqual([4, 4]);
    }
  });
});

describe('the cap', () => {
  it('prints the month total, whole, at 11/700 in `ink`, once per column', () => {
    const { container } = settle([point('2026-01', 1000, 763.7), point('2026-02', 596, 0)]);
    const labels = caps(container);
    expect(labels.map((l) => spaced(l.textContent))).toEqual(['1 764', '596']);
    for (const l of labels) {
      expect({
        size: l.getAttribute('font-size'),
        weight: l.getAttribute('font-weight'),
        fill: l.getAttribute('fill'),
      }).toEqual({ size: '11', weight: '700', fill: 'var(--color-chart-ink)' });
    }
  });

  // recharts labels only the parts it draws, so a kind's label index skips the months it is 0 in.
  it('reads each column its own total where a kind skips a month', () => {
    const { container } = settle([
      point('2026-01', 300, 0),
      point('2026-02', 250, 150),
      point('2026-03', 0, 120),
      point('2026-04', 200, 0),
      point('2026-05', 100, 50),
    ]);
    expect(caps(container).map((l) => spaced(l.textContent))).toEqual([
      '300',
      '400',
      '120',
      '200',
      '150',
    ]);
  });

  it('follows the language: «1,764» in English', () => {
    useSettings.setState({ language: 'en' });
    const { container } = settle([point('2026-01', 1000, 763.7)]);
    expect(caps(container).map((l) => l.textContent)).toEqual(['1,764']);
  });

  it('sits just above the top of the stack', () => {
    const { container } = settle([point('2026-01', 300, 200), point('2026-02', 0, 150)]);
    const labels = caps(container);
    const tops = column(container, 'coupon').map((c) => box(c).y);
    expect(labels).toHaveLength(2);
    labels.forEach((l, i) => expect(Number(l.getAttribute('y'))).toBeLessThan(tops[i]));
  });
});

// #661: past twelve months a month name repeats, and the tooltip must still read its own row.
describe('a history longer than twelve months', () => {
  const HISTORY = [
    point('2025-11', 100, 0),
    point('2025-12', 101, 0),
    point('2026-11', 102, 0),
    point('2026-12', 103, 0),
    point('2027-01', 104, 0),
  ];
  // With five columns on the 400 px mock, x = 300 lands on the fourth: the later «гру».
  const LATER_DEC = 300;

  it('shows the later month its own figures on a tap below md', () => {
    const { container } = settle(HISTORY);
    fireEvent.click(container.querySelector('.recharts-wrapper')!, {
      clientX: LATER_DEC,
      clientY: 100,
    });
    expect(tooltip(container)).toEqual({ label: 'гру', values: ['103,00', '0,00', '103,00'] });
  });

  it('shows the later month its own figures on hover at md', () => {
    breakpoint.wide = true;
    const { container } = settle(HISTORY);
    fireEvent.mouseMove(container.querySelector('.recharts-wrapper')!, {
      clientX: LATER_DEC,
      clientY: 100,
    });
    act(() => vi.advanceTimersByTime(100));
    expect(tooltip(container)).toEqual({ label: 'гру', values: ['103,00', '0,00', '103,00'] });
  });

  const ticks = (container: HTMLElement) =>
    [...container.querySelectorAll('.recharts-cartesian-axis-tick-value')].map(
      (t) => t.textContent,
    );

  it('reads the short month name on the ticks, in Ukrainian', () => {
    const { container } = settle(HISTORY);
    expect(ticks(container)).toEqual(['лис', 'гру', 'лис', 'гру', 'січ']);
  });

  it('reads the short month name on the ticks, in English', () => {
    useSettings.setState({ language: 'en' });
    const { container } = settle(HISTORY);
    expect(ticks(container)).toEqual(['Nov', 'Dec', 'Nov', 'Dec', 'Jan']);
  });
});

// The chart's container on /payouts, at 1440 and at 360: the plot is this less the 12 px right
// margin, so a month is 280 / n wide at 360 and 607 / n at 1440.
const NARROW = 292;
const WIDE = 619;

/** `n` months from 2025-02, each a dividend of `totalOf(i)`. */
const months = (n: number, totalOf: (i: number) => number) =>
  Array.from({ length: n }, (_, i) => {
    const at = 2025 * 12 + 1 + i;
    return point(`${Math.floor(at / 12)}-${String((at % 12) + 1).padStart(2, '0')}`, totalOf(i), 0);
  });

const capHalf = (el: Element) => (el.textContent!.length * 11 * MONO_ADVANCE) / 2;
const capX = (el: Element) => Number(el.getAttribute('x'));
/** The centre of the nth column's dividend part: where its cap stands. */
const centreOf = (container: HTMLElement, i: number) => {
  const b = box(column(container, 'dividend')[i]);
  return b.x + b.width / 2;
};

// #772: past about a year at 360 a column is narrower than its cap, and the caps ran into one string.
describe('caps that would collide (#772)', () => {
  it.each([17, 24])('%i months on a narrow plot: no two drawn caps overlap', (n) => {
    chart.width = NARROW;
    const { container } = settle(months(n, (i) => 220 + 10 * i));
    const drawn = caps(container);
    const overlapping = drawn.flatMap((a, i) =>
      drawn
        .slice(i + 1)
        .filter((b) => Math.abs(capX(a) - capX(b)) < capHalf(a) + capHalf(b) - 1e-9)
        .map((b) => [a.textContent, b.textContent]),
    );
    expect(overlapping).toEqual([]);
    expect(drawn.length).toBeGreaterThan(0);
    expect(drawn.length).toBeLessThan(n);
  });

  // The 900 sits between a 500 and a 400 and keeps its cap against both. The 300s tie in a left run
  // of six, where the earlier month's picks (0, 2, 4) differ from the later's (1, 3, 5), and a
  // right run of eight.
  it('keeps the larger total, and the earlier month on a tie', () => {
    chart.width = NARROW;
    const totals: Record<number, number> = { 6: 500, 7: 900, 8: 400 };
    const { container } = settle(months(17, (i) => totals[i] ?? 300));
    const kept = [0, 2, 4, 7, 9, 11, 13, 15];
    const drawn = caps(container);
    expect(drawn.map((l) => l.textContent)).toEqual(kept.map((i) => String(totals[i] ?? 300)));
    // recharts writes its coordinates to four decimals; a cap at the plot's edge moves inward (#326).
    const plot = { x: 0, width: NARROW - 12 };
    drawn.forEach((l, k) =>
      expect(capX(l)).toBeCloseTo(
        clampLabelX(centreOf(container, kept[k]), l.textContent!, 11, plot),
        3,
      ),
    );
  });

  // Two three-digit caps one column apart whose boxes meet edge to edge: the plot is the chart less
  // its 12 px right margin, so a width of 12 + 2 × a cap's own makes each column exactly a cap wide.
  it('draws two caps that only touch', () => {
    chart.width = 12 + 2 * (3 * 11 * MONO_ADVANCE);
    const { container } = settle(months(2, () => 300));
    expect(caps(container)).toHaveLength(2);
  });

  describe('draws every cap where all fit', () => {
    const SEED = TEST_LEDGERS.find((l) => l.name === 'seed')!.input;
    const seed = viewOf(SEED as AllTables, SEED.today).view.payouts.months.map((m) => ({
      month: m.month,
      dividends: m.dividends,
      coupons: m.coupons,
      total: m.total,
    }));

    it('the seed at 360', () => {
      chart.width = NARROW;
      const { container } = settle(seed);
      const f = makeFormat('uk');
      expect(seed.length).toBeGreaterThan(0);
      expect(caps(container).map((l) => spaced(l.textContent))).toEqual(
        seed.map((m) => spaced(f.numWhole(m.total))),
      );
    });

    it('24 months at 1440', () => {
      chart.width = WIDE;
      const { container } = settle(months(24, (i) => 220 + 10 * i));
      expect(caps(container)).toHaveLength(24);
    });

    // #326: a cap that fits is not moved, whichever width the seed is drawn at.
    it.each([NARROW, WIDE])('the seed at %i: every cap stands on its column centre', (width) => {
      chart.width = width;
      const { container } = settle(seed);
      const parts = [...column(container, 'dividend'), ...column(container, 'coupon')];
      // A coupon-only month has no dividend part, so both kinds are read; one centre per column.
      const centres = [
        ...new Map(
          parts.map((part) => {
            const b = box(part);
            const centre = b.x + b.width / 2;
            return [centre.toFixed(3), centre] as const;
          }),
        ).values(),
      ].sort((a, b) => a - b);
      const drawn = caps(container);
      expect(centres).toHaveLength(seed.length);
      expect(drawn).toHaveLength(seed.length);
      drawn.forEach((l, i) => expect(capX(l)).toBeCloseTo(centres[i], 3));
    });
  });
});

// #326: past about half a year at 360 the first column's cap began left of the chart and lost its
// leading digit, and the last column's ran past the plot.
describe("caps at the plot's edges (#326)", () => {
  // The plot is the chart less its 12 px right margin.
  const PLOT = { x: 0, width: NARROW - 12 };
  const twelve = () => {
    const data = months(12, (i) => (i === 11 ? 1500 : 300));
    data[0] = point(data[0].month, 1000, 763.7);
    return data;
  };

  it.each([
    ['uk', '1 764', '1 500'],
    ['en', '1,764', '1,500'],
  ] as const)(
    'twelve months at 360 in %s: every drawn cap lies inside the plot, the first and the last included',
    (language, first, last) => {
      useSettings.setState({ language });
      chart.width = NARROW;
      const { container } = settle(twelve());
      const drawn = caps(container);
      expect([spaced(drawn[0].textContent), spaced(drawn[drawn.length - 1].textContent)]).toEqual([
        first,
        last,
      ]);
      const outside = drawn
        .map((l) => ({
          text: l.textContent,
          left: capX(l) - capHalf(l),
          right: capX(l) + capHalf(l),
        }))
        .filter((c) => c.left < PLOT.x - 1e-9 || c.right > PLOT.x + PLOT.width + 1e-9);
      expect(outside).toEqual([]);
    },
  );

  // Unmoved, «1 764» at 11.667 and «7» at 35.0 clear each other; moved to 16.5 they would not.
  it('a cap moved inward hides a smaller neighbour it would now overlap, and keeps its own', () => {
    chart.width = NARROW;
    const data = months(12, () => 300);
    data[0] = point(data[0].month, 1000, 763.7);
    data[1] = point(data[1].month, 7, 0);
    const { container } = settle(data);
    const drawn = caps(container);
    const texts = drawn.map((l) => spaced(l.textContent));
    expect(texts.slice(0, 2)).toEqual(['1 764', '300']);
    expect(texts).not.toContain('7');
    expect(capX(drawn[0])).toBeCloseTo(PLOT.x + capHalf(drawn[0]), 3);
    const overlapping = drawn.flatMap((a, i) =>
      drawn
        .slice(i + 1)
        .filter((b) => Math.abs(capX(a) - capX(b)) < capHalf(a) + capHalf(b) - 1e-9)
        .map((b) => [a.textContent, b.textContent]),
    );
    expect(overlapping).toEqual([]);
  });
});

describe("the tooltip's total (#772)", () => {
  const ONE = [point('2026-01', 1000, 763.7)];
  const total = (container: HTMLElement) => {
    const row = container.querySelector('[data-tooltip-total]');
    return {
      name: row?.querySelector('[data-tooltip-name]')?.textContent ?? null,
      value: spaced(row?.querySelector('[data-tooltip-value]')?.textContent ?? null),
      last:
        row !== null && row === container.querySelector('[data-chart-tooltip]')?.lastElementChild,
    };
  };

  it('is its own last row on a tap below md', () => {
    const { container } = settle(ONE);
    fireEvent.click(container.querySelector('.recharts-wrapper')!, { clientX: 200, clientY: 100 });
    expect(total(container)).toEqual({ name: 'Разом', value: '1 763,70', last: true });
  });

  it('is its own last row on hover at md', () => {
    breakpoint.wide = true;
    const { container } = settle(ONE);
    fireEvent.mouseMove(container.querySelector('.recharts-wrapper')!, {
      clientX: 200,
      clientY: 100,
    });
    act(() => vi.advanceTimersByTime(100));
    expect(total(container)).toEqual({ name: 'Разом', value: '1 763,70', last: true });
  });

  it('reads «Total» in English', () => {
    useSettings.setState({ language: 'en' });
    const { container } = settle(ONE);
    fireEvent.click(container.querySelector('.recharts-wrapper')!, { clientX: 200, clientY: 100 });
    expect(total(container)).toEqual({ name: 'Total', value: '1,763.70', last: true });
  });
});
