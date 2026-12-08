// @vitest-environment jsdom
// Tap to pin on the five charts that carry a tooltip, below `md`
// (`docs/superpowers/specs/2026-11-05-layout-refresh/charts.md` § Перенесено; /seasonality by
// wave 25, `open-values-charts-type.md` § Signed).
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { cloneElement, type ReactElement } from 'react';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import type { Asset } from '@quirenote/core/types';

// Below `md` unless a test crosses the breakpoint.
const breakpoint = { wide: false, listeners: new Set<() => void>() };
vi.stubGlobal('matchMedia', (query: string) => ({
  get matches() {
    return query.includes('min-width') && breakpoint.wide;
  },
  media: query,
  addEventListener: (_: string, f: () => void) => breakpoint.listeners.add(f),
  removeEventListener: (_: string, f: () => void) => breakpoint.listeners.delete(f),
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
  onchange: null,
}));
afterAll(() => vi.unstubAllGlobals());

function cross(wide: boolean) {
  breakpoint.wide = wide;
  act(() => breakpoint.listeners.forEach((f) => f()));
}

// jsdom lays nothing out, so the container hands its chart a fixed size instead of measuring one.
vi.mock('recharts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('recharts')>()),
  ResponsiveContainer: ({
    children,
  }: {
    children: ReactElement<{ width?: number; height?: number }>;
  }) => cloneElement(children, { width: 400, height: 200 }),
}));

const { AttributeChart } = await import('./AttributeChart');
const { BalancesArea } = await import('./BalancesArea');
const { PayoutsBars } = await import('./PayoutsBars');
const { SeasonalityBars } = await import('./SeasonalityBars');
const { YieldLines } = await import('./YieldLines');

afterEach(() => {
  cleanup();
  breakpoint.wide = false;
});

const DATES = ['2026-01-05', '2026-02-05', '2026-03-05', '2026-04-05', '2026-05-05'];
const ASSET = { id: 'a1', name: 'Asset one', colorKey: 'c1' } as Asset;

// Five points on each: with recharts reading jsdom's zero-sized rect as the origin, x = 130 lands
// on the second point and x = 300 on the fourth of every plot here, and y = 198 is the x-axis strip
// under the plot. With two points, x = 380 lands on the second.
const CHARTS: [string, (n?: number) => ReactElement][] = [
  [
    'Balances',
    (n = 5) => (
      <BalancesArea
        data={DATES.slice(0, n).map((date, i) => ({ date, total: 100_000 + i * 1000 }))}
      />
    ),
  ],
  [
    'Payouts',
    (n = 5) => (
      <PayoutsBars
        data={['2026-01', '2026-02', '2026-03', '2026-04', '2026-05']
          .slice(0, n)
          .map((month, i) => ({
            month,
            dividends: 100 + i,
            coupons: 50 + i,
            total: 150 + 2 * i,
          }))}
      />
    ),
  ],
  [
    'Seasonality',
    (n = 5) => (
      <SeasonalityBars
        data={[1, 2, 3, 4, 5].slice(0, n).map((day, i) => ({ day, actual: 100 + i }))}
      />
    ),
  ],
  [
    'Yield',
    (n = 5) => (
      <YieldLines data={DATES.slice(0, n).map((date, i) => ({ date, a1: i }))} assets={[ASSET]} />
    ),
  ],
  [
    'Attribute item',
    (n = 5) => (
      <AttributeChart
        series={DATES.slice(0, n).map((date, i) => ({ date, a1: i }))}
        asset={
          {
            ...ASSET,
            yieldType: 'capitalization',
            expectedPct: 10,
            firstPurchase: DATES[0],
          } as Asset
        }
        assets={[ASSET]}
        transactions={[]}
        toMaturity={undefined}
      />
    ),
  ],
];

function tap(container: HTMLElement, x: number, y = 100) {
  const plot = container.querySelector('.recharts-wrapper');
  if (!plot) throw new Error('no chart mounted');
  fireEvent.click(plot, { clientX: x, clientY: y });
}

function pinned(container: HTMLElement) {
  const box = container.querySelector<HTMLElement>('.recharts-tooltip-wrapper');
  return {
    shown: box?.style.visibility === 'visible',
    label: container.querySelector('[data-tooltip-date]')?.textContent ?? null,
    highlight: container.querySelector('.recharts-active-dot, .recharts-tooltip-cursor') !== null,
  };
}

describe.each(CHARTS)('%s below md', (_name, chart) => {
  it('pins on a tap and releases on a second tap on the same point', () => {
    const { container } = render(chart());
    tap(container, 130);
    expect(pinned(container)).toMatchObject({ shown: true, highlight: true });

    tap(container, 130);
    expect(pinned(container)).toMatchObject({ shown: false, highlight: false });

    // And a third tap pins it again: the release is not a dead end.
    tap(container, 130);
    expect(pinned(container)).toMatchObject({ shown: true, highlight: true });
  });

  it('moves the pin on a tap on another point', () => {
    const { container } = render(chart());
    tap(container, 130);
    const first = pinned(container).label;
    tap(container, 300);
    const moved = pinned(container);
    expect(moved.shown).toBe(true);
    expect(moved.label).not.toBe(first);
  });

  it('releases the pin on Escape, highlight and all, and the next tap pins again', () => {
    const { container } = render(chart());
    tap(container, 130);
    expect(pinned(container).shown).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(pinned(container)).toMatchObject({ shown: false, highlight: false });
    // recharts keeps its own box dismissed while the point is unchanged, so the highlight tells.
    tap(container, 130);
    expect(pinned(container).highlight).toBe(true);
  });

  // #660: a tap outside the chart releases as a second tap and Escape do.
  it('releases the pin on a tap outside the chart, and the next tap pins again', () => {
    const { container } = render(
      <>
        <button type="button">outside</button>
        {chart()}
      </>,
    );
    tap(container, 130);
    expect(pinned(container).shown).toBe(true);
    fireEvent.click(container.querySelector('button')!);
    expect(pinned(container)).toMatchObject({ shown: false, highlight: false });
    tap(container, 130);
    expect(pinned(container)).toMatchObject({ shown: true, highlight: true });
  });

  // A control outside that stops its click's propagation is still a tap outside.
  it('releases on a tap outside whose handler stops the click', () => {
    const { container } = render(
      <>
        <button type="button">outside</button>
        {chart()}
      </>,
    );
    const button = container.querySelector('button')!;
    button.addEventListener('click', (e) => e.stopPropagation());
    tap(container, 130);
    expect(pinned(container).shown).toBe(true);
    fireEvent.click(button);
    expect(pinned(container)).toMatchObject({ shown: false, highlight: false });
  });

  // A real tap lands on something inside the chart, not on its wrapper: the chart it pinned is
  // the wrapper around that target, so the axis strip under it still counts as inside.
  it('reads a pin made on an inner node as this chart, so the axis strip changes nothing', () => {
    const { container } = render(chart());
    const surface = container.querySelector('svg.recharts-surface')!;
    fireEvent.click(surface, { clientX: 130, clientY: 100 });
    const at = pinned(container);
    expect(at.shown).toBe(true);
    tap(container, 300, 198);
    expect(pinned(container)).toEqual(at);
  });

  // A pan never ends in a click, so a scroll that starts outside leaves the pin where it is.
  it('keeps the pin through a scroll that starts outside the chart', () => {
    const { container } = render(chart());
    tap(container, 130);
    fireEvent.pointerDown(document.body, { pointerType: 'touch' });
    fireEvent.scroll(window);
    fireEvent.pointerUp(document.body, { pointerType: 'touch' });
    expect(pinned(container)).toMatchObject({ shown: true, highlight: true });
  });

  it('ignores a tap off the plot, on the axis under it', () => {
    const { container } = render(chart());
    tap(container, 130);
    const at = pinned(container);
    tap(container, 300, 198);
    expect(pinned(container)).toEqual(at);

    tap(container, 130);
    tap(container, 300, 198);
    expect(pinned(container)).toMatchObject({ shown: false, highlight: false });
  });

  it('releases on a tap on the point a shorter series moved the pin to', () => {
    const { container, rerender } = render(chart());
    tap(container, 300);
    rerender(chart(2));
    expect(pinned(container).shown).toBe(true);
    tap(container, 380);
    expect(pinned(container)).toMatchObject({ shown: false, highlight: false });
  });

  it('releases on one tap a pin a click moved while the screen was wide', () => {
    const { container } = render(chart());
    tap(container, 300);
    const fourth = pinned(container).label;
    tap(container, 300);
    tap(container, 130);
    cross(true);
    // recharts records a click at any width, so back below md its pin is the fourth point.
    tap(container, 300);
    cross(false);
    expect(pinned(container)).toMatchObject({ shown: true, label: fourth });
    tap(container, 300);
    expect(pinned(container)).toMatchObject({ shown: false, highlight: false });
  });

  it('releases on one tap a pin made by a click while the screen was wide', () => {
    const { container } = render(chart());
    cross(true);
    tap(container, 300);
    cross(false);
    expect(pinned(container).shown).toBe(true);
    tap(container, 300);
    expect(pinned(container)).toMatchObject({ shown: false, highlight: false });
  });

  // recharts' keyboard walk shows the same rows a pin does, but no tap made it.
  it('leaves a keyboard-only tooltip to recharts: after Escape the next arrow shows it', () => {
    const { container } = render(chart());
    key(container, 'ArrowRight');
    expect(pinned(container).shown).toBe(true);
    key(container, 'Escape');
    key(container, 'ArrowRight');
    expect(pinned(container)).toMatchObject({ shown: true, highlight: true });
  });

  it('pins on a first tap at the point the keyboard reached', () => {
    const { container } = render(chart());
    key(container, 'ArrowRight');
    const reached = pinned(container).label;
    tap(container, 130);
    expect(pinned(container)).toMatchObject({ shown: true, label: reached });
  });

  // #770: after a release nothing shows until a tap or an arrow key, and an arrow walks again,
  // also when the tap's compat mousemove left recharts' pointer on the plot.
  for (const how of ['Escape', 'outside'] as const)
    for (const hovered of [false, true])
      it(`walks again after a release by ${how}${hovered ? ', the pointer still over the plot' : ''}`, async () => {
        const { container } = render(
          <>
            <button type="button">outside</button>
            {chart()}
          </>,
        );
        const plot = container.querySelector<HTMLElement>('.recharts-wrapper')!;
        if (hovered) {
          fireEvent.mouseMove(plot, { clientX: 130, clientY: 100 });
          // recharts throttles mousemove to a frame.
          await frame();
        }
        tap(container, 130);
        const tapped = pinned(container).label;
        expect(pinned(container).shown).toBe(true);
        if (how === 'Escape') fireEvent.keyDown(document, { key: 'Escape' });
        else {
          if (hovered) fireEvent.mouseLeave(plot);
          fireEvent.click(container.querySelector('button')!);
        }
        fireEvent.focus(plot);
        expect(pinned(container)).toMatchObject({ shown: false, highlight: false });
        fireEvent.keyDown(plot, { key: 'ArrowRight' });
        expect(pinned(container)).toMatchObject({ shown: true, highlight: true });
        // The walk moves on, not held at the released tap.
        fireEvent.keyDown(plot, { key: 'ArrowRight' });
        expect(pinned(container).label).not.toBe(tapped);
        // The tap pin is unchanged after a walk: a tap pins, a second releases.
        tap(container, 300);
        expect(pinned(container)).toMatchObject({ shown: true, highlight: true });
        tap(container, 300);
        expect(pinned(container)).toMatchObject({ shown: false, highlight: false });
      });

  // recharts sets its hover from a finger dragged over the plot whatever the trigger is, and nothing
  // clears it on touchend: a walk's `hover` trigger would rank it above the arrow keys for good.
  for (const lift of ['touchEnd', 'touchCancel'] as const)
    for (const late of [false, true])
      it(`keeps walking after a finger dragged over the plot ends in ${lift}${late ? ' as its last move lands' : ''}`, async () => {
        const { container } = render(chart());
        const plot = container.querySelector<HTMLElement>('.recharts-wrapper')!;
        tap(container, 130);
        fireEvent.keyDown(document, { key: 'Escape' });
        fireEvent.focus(plot);
        fireEvent.keyDown(plot, { key: 'ArrowRight' });
        const walked = pinned(container).label;
        fireEvent.touchMove(plot, { touches: [{ clientX: 300, clientY: 100 }] });
        // recharts applies a touchmove a frame late: the lift comes after it, or before it has.
        if (!late) {
          await frame();
          expect(pinned(container).label).not.toBe(walked);
        }
        fireEvent[lift](plot);
        await frame();
        fireEvent.keyDown(plot, { key: 'ArrowRight' });
        const first = pinned(container);
        expect(first).toMatchObject({ shown: true, highlight: true });
        expect(first.label).not.toBe(walked);
        fireEvent.keyDown(plot, { key: 'ArrowRight' });
        expect(pinned(container).label).not.toBe(first.label);
      });

  // Only a finger that began on the chart has a hover there to end: a scroll that starts outside
  // is none of its business.
  it('does not end the chart’s hover on a touchend that began outside it', async () => {
    const { container } = render(chart());
    const plot = container.querySelector<HTMLElement>('.recharts-wrapper')!;
    tap(container, 130);
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.focus(plot);
    fireEvent.keyDown(plot, { key: 'ArrowRight' });
    const left = vi.fn();
    plot.addEventListener('mouseout', left);
    fireEvent.touchEnd(document.body);
    fireEvent.touchCancel(document.body);
    await frame();
    expect(left).not.toHaveBeenCalled();
  });

  // The leaving is the chart's own: what holds the chart has not been left.
  it('ends the hover of the chart alone, not its container’s, on a lift and on an arrow', () => {
    const left = vi.fn();
    const { container } = render(<div onMouseLeave={left}>{chart()}</div>);
    const plot = container.querySelector<HTMLElement>('.recharts-wrapper')!;
    tap(container, 130);
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.focus(plot);
    fireEvent.keyDown(plot, { key: 'ArrowRight' });
    fireEvent.touchEnd(plot);
    expect(left).not.toHaveBeenCalled();
  });

  // The walk is a keyboard-only tooltip again: a tap outside leaves it, as on a chart nobody tapped.
  it('leaves a walk after a release alone on a tap outside', () => {
    const { container } = render(
      <>
        <button type="button">outside</button>
        {chart()}
      </>,
    );
    const plot = container.querySelector<HTMLElement>('.recharts-wrapper')!;
    tap(container, 130);
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.focus(plot);
    fireEvent.keyDown(plot, { key: 'ArrowRight' });
    const walking = pinned(container);
    expect(walking).toMatchObject({ shown: true, highlight: true });
    fireEvent.click(container.querySelector('button')!);
    expect(pinned(container)).toEqual(walking);
  });
});

// #661: past twelve months a month name repeats; the later one is its own point, so it releases.
describe('Payouts with a repeated month name', () => {
  it('releases the later of two same-named months on a second tap', () => {
    const { container } = render(
      <PayoutsBars
        data={['2025-11', '2025-12', '2026-11', '2026-12', '2027-01'].map((month, i) => ({
          month,
          dividends: 100 + i,
          coupons: 0,
          total: 100 + i,
        }))}
      />,
    );
    tap(container, 300);
    expect(pinned(container)).toMatchObject({ shown: true, label: 'гру' });
    expect(container.querySelector('[data-tooltip-value]')?.textContent).toBe('103,00');
    tap(container, 300);
    expect(pinned(container)).toMatchObject({ shown: false, highlight: false });
  });
});

// «Атрибути»'s bond runs on toward its maturity, and recharts reads the last point for a tap out
// there: the chart reads nothing past the line, so that tap pins nothing.
describe('the Attribute item, past the line’s last point', () => {
  const bond = {
    ...ASSET,
    yieldType: 'fixed_coupon',
    expectedPct: 16,
    firstPurchase: DATES[0],
    maturity: '2026-12-05',
  } as Asset;
  const chart = () => (
    <AttributeChart
      series={DATES.map((date, i) => ({ date, a1: i }))}
      asset={bond}
      assets={[bond]}
      transactions={[]}
      toMaturity={{ kind: 'running', daysLeft: 214, daysTotal: 334 }}
    />
  );

  it('pins a tap on the line and a tap on the run-on pins nothing', () => {
    const { container } = render(chart());
    tap(container, 130);
    expect(pinned(container)).toMatchObject({ shown: true, highlight: true });
    tap(container, 300);
    expect(pinned(container)).toMatchObject({ shown: false, highlight: false });
    tap(container, 130);
    expect(pinned(container)).toMatchObject({ shown: true, highlight: true });
  });

  // A walk answers a tap's touchend with a pointer leaving, a frame later too, until the tap's own
  // click ends the walk: that second leaving must not undo the run-on the click has just read.
  for (const walking of [true, false])
    it(`still pins nothing on a tap on the run-on after a touchend${walking ? ' that ends a walk' : ''}`, async () => {
      const { container } = render(chart());
      const plot = container.querySelector<HTMLElement>('.recharts-wrapper')!;
      tap(container, 130);
      if (walking) {
        fireEvent.keyDown(document, { key: 'Escape' });
        fireEvent.focus(plot);
        fireEvent.keyDown(plot, { key: 'ArrowRight' });
      }
      fireEvent.touchEnd(plot);
      tap(container, 300);
      await frame();
      expect(pinned(container)).toMatchObject({ shown: false, highlight: false });
    });
});

function frame() {
  return act(() => new Promise<void>((r) => requestAnimationFrame(() => r())));
}

function key(container: HTMLElement, k: string) {
  const plot = container.querySelector<HTMLElement>('.recharts-wrapper');
  if (!plot) throw new Error('no chart mounted');
  fireEvent.focus(plot);
  fireEvent.keyDown(plot, { key: k });
}
