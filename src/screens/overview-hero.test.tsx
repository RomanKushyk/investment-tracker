// @vitest-environment jsdom
// /overview's top (shell.md § Page; loading-and-compositions.md H3; open-values-shell-controls.md
// item 8): one hero card — the capital, the period's change on its row, the rate line under that
// row — then four tiles under «Показники», where the XIRR line and the cash-short chip stay.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, waitFor, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import { makeFormat } from '@quirenote/core/money';
import type { PeriodOption } from '@quirenote/core/period';
import type { BalanceChartPoint } from '@quirenote/core/view/balances';
import { buildSeedBackup } from '@quirenote/core/seed';
import type { Asset, Transaction } from '@quirenote/core/types';
import { viewBody } from '@quirenote/core/view/serve';
import { RouterProvider } from '../__fixtures__/router';
import { fakeApi, type FakeApi } from '../__fixtures__/fake-api';
import { uk } from '../i18n/messages';

const SEED = buildSeedBackup('2026-07-28T12:00:00');
const TODAY = '2026-07-28';
const f = makeFormat('uk');
type Rows = { assets: Asset[]; transactions: Transaction[]; prices: typeof SEED.prices };
const seedRows = (): Rows => ({
  assets: SEED.assets as Asset[],
  transactions: SEED.transactions as Transaction[],
  prices: SEED.prices,
});
const overviewOf = (rows: Rows) =>
  viewBody({
    assets: rows.assets,
    transactions: rows.transactions,
    userPrices: rows.prices,
    archiveRows: [],
    paymentDates: [],
    today: TODAY,
    fx: undefined,
  }).view.periods.all.overview;

let api: FakeApi;
vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => api.fetch(input, init));
vi.mock('../components/charts/YieldLines', () => ({ YieldLines: () => null }));
// What the hero hands its area, read off the chart's one prop: jsdom draws no chart to read.
const areaData: BalanceChartPoint[][] = [];
vi.mock('../components/charts/CapitalArea', () => ({
  CapitalArea: ({ data }: { data: BalanceChartPoint[] }) => {
    areaData.push(data);
    return null;
  },
}));

// Set before the route graph loads: the persisted stores read `localStorage` as they load.
const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
vi.stubGlobal('__APP_VERSION__', '0.0.0');
// Reduced motion is answered yes, so a figure renders at its value and not mid-tween.
vi.stubGlobal('matchMedia', (query: string) => ({
  matches: query.includes('min-width') || query.includes('prefers-reduced-motion: reduce'),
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
  globalThis.ResizeObserver ??
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
);
afterAll(() => vi.unstubAllGlobals());

const { routes } = await import('../routes');
const { useSettings } = await import('../state/settings');

afterEach(() => {
  cleanup();
  useSettings.setState(useSettings.getInitialState(), true);
});

async function open(
  rows: Rows,
  currency: 'UAH' | 'USD' = 'UAH',
  rated = true,
  period: PeriodOption = 'all',
) {
  api = fakeApi(rows, { today: TODAY });
  api.fx = rated ? { rate: 40, date: TODAY } : undefined;
  // The period is the account's: the view's answer overwrites the device's copy.
  api.settings = JSON.stringify({ period });
  useSettings.setState({ currency, period });
  const client = new QueryClient();
  const router = createMemoryRouter(routes, { initialEntries: ['/overview'] });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(document.querySelector('main [data-hero]')).not.toBeNull());
}

/** The hero's parts: the figure, the change on its row, and the rate line under that row. */
function hero() {
  const root = document.querySelector<HTMLElement>('main [data-hero]')!;
  const figure = root.querySelector<HTMLElement>('[elementtiming="figures"]')!;
  const change = figure.nextElementSibling as HTMLElement;
  const rate = figure.parentElement!.nextElementSibling as HTMLElement;
  return { root, figure, change, rate };
}

/** The tiles under «Показники», in mount order, each read as label, value and sub-line. */
function tiles() {
  const heading = within(document.querySelector('main')!).getByRole('heading', {
    name: uk.analytics.overview.figures,
  });
  const grid = heading.nextElementSibling!;
  return [...grid.children].map((tile) => {
    const [label, value, sub] = [...tile.children] as HTMLElement[];
    return { tile, label: label.textContent, value, sub };
  });
}

describe('the hero', () => {
  it('stands first, before «Показники», and is labelled with the capital', async () => {
    await open(seedRows());
    const { root } = hero();
    const figures = within(document.querySelector('main')!).getByRole('heading', {
      name: uk.analytics.overview.figures,
    });
    expect(root.compareDocumentPosition(figures) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(root.firstElementChild!.firstElementChild!.textContent).toBe(
      uk.analytics.overview.totalCapital,
    );
  });

  it('draws the capital at the display role, its ₴ apart', async () => {
    const o = overviewOf(seedRows());
    await open(seedRows());
    const { figure } = hero();
    expect(figure.textContent).toBe(f.money(o.total));
    expect(figure.querySelectorAll('.text-unit')).toHaveLength(1);
    expect(figure.className).toMatch(/(?:^|\s)text-display-capital(?:\s|$)/);
    expect(figure.className).toContain('max-md:text-display-capital-sm');
  });

  it('reads the change beside it: the amount and the %, then «від» and the full date, muted', async () => {
    const o = overviewOf(seedRows());
    await open(seedRows());
    const { change } = hero();
    expect(change.textContent).toBe(
      `${f.signedMoney(o.net.uah!)} · ${f.pct(o.net.pct!)} від 03.02.2026`,
    );
    const [figures, since] = [...change.children] as HTMLElement[];
    expect(figures.className).toContain('text-pos');
    expect(figures.className).toContain('font-bold');
    expect(since.textContent).toBe('від 03.02.2026');
    expect(since.className).toContain('text-muted');
  });

  it('paints a loss in neg', async () => {
    // Halving the July prices takes the capital below what went in over the history.
    const seed = seedRows();
    const rows = {
      ...seed,
      prices: seed.prices.map((p) => (p.asOf >= '2026-07-01' ? { ...p, price: p.price / 2 } : p)),
    };
    const o = overviewOf(rows);
    expect(o.net.uah).toBeLessThan(0);
    await open(rows);
    const [figures] = [...hero().change.children] as HTMLElement[];
    expect(figures.textContent).toBe(`${f.signedMoney(o.net.uah!)} · ${f.pct(o.net.pct!)}`);
    expect(figures.className).toContain('text-neg');
    expect(figures.className).not.toContain('text-pos');
  });

  it('converts the capital and the change under $', async () => {
    const o = overviewOf(seedRows());
    await open(seedRows(), 'USD');
    const { figure, change } = hero();
    expect(figure.textContent).toBe(f.money(o.total / 40, 'USD'));
    expect(change.firstElementChild!.textContent).toBe(
      `${f.signedMoney(o.net.uah! / 40, 'USD')} · ${f.pct(o.net.pct!)}`,
    );
  });

  it('reads the amount «—» in muted under $ with no rate, and keeps the % in its sign’s paint', async () => {
    const o = overviewOf(seedRows());
    await open(seedRows(), 'USD', false);
    const [figures] = [...hero().change.children] as HTMLElement[];
    const amount = figures.firstElementChild as HTMLElement;
    expect(amount.textContent).toBe('—');
    expect(amount.className).toContain('text-muted');
    expect(figures.textContent).toBe(`— · ${f.pct(o.net.pct!)}`);
    expect(figures.className).toContain('text-pos');
  });

  it('puts the rate line under the change row: the other currency, then the dated NBU rate, one muted 12 px line', async () => {
    const o = overviewOf(seedRows());
    await open(seedRows());
    const { rate } = hero();
    const NB = String.fromCharCode(0xa0);
    expect(rate.textContent).toBe(`${f.money(o.total / 40, 'USD')} · НБУ${NB}40 на${NB}28.07.2026`);
    expect(rate.className).toContain('text-small');
    expect(rate.className).toContain('text-muted');
    expect(rate.className).not.toContain('text-pos');
  });

  it('draws the capital’s area, 110 tall, under the text', async () => {
    await open(seedRows());
    const area = hero().root.querySelector<HTMLElement>('[data-hero-area]')!;
    expect(area).not.toBeNull();
    expect(area.className).toContain('h-[110px]');
    expect(hero().root.lastElementChild).toBe(area);
  });

  it('hands its area the capital series from the window’s first snapshot, at «1 місяць»', async () => {
    const body = viewBody({
      assets: SEED.assets as Asset[],
      transactions: SEED.transactions as Transaction[],
      userPrices: SEED.prices,
      archiveRows: [],
      paymentDates: [],
      today: TODAY,
      fx: undefined,
    }).view;
    const w = body.periods['1m'].window!;
    const all = body.balances.chart;
    // Not vacuous: the full history reaches back before the window.
    expect(all[0].date < w.from).toBe(true);
    areaData.length = 0;
    await open(seedRows(), 'UAH', true, '1m');
    await waitFor(() => expect(hero().change.textContent).toContain('від 27.06.2026'));
    const data = areaData.at(-1)!;
    expect(data.length).toBeGreaterThan(1);
    expect(data[0].date >= w.from).toBe(true);
    expect(data.at(-1)!.date <= w.to).toBe(true);
    expect(data).toEqual(all.filter((p) => p.date >= w.from && p.date <= w.to));
  });

  it('keeps its area from the keyboard and the screen reader: the figures are printed above it', async () => {
    await open(seedRows());
    const area = hero().root.querySelector('[data-hero-area]')!;
    expect(area.getAttribute('aria-hidden')).toBe('true');
  });

  it('holds neither the XIRR line nor the cash-short chip', async () => {
    await open(seedRows());
    const text = hero().root.textContent!;
    expect(text).not.toMatch(/XIRR/);
    expect(text).not.toContain(uk.analytics.cashShort);
  });
});

describe('a window with no baseline (loading-and-compositions.md § Перенесено)', () => {
  // Held since February, first valued in June: a 3-month window opens against nothing valued.
  const late = () => ({ ...seedRows(), prices: SEED.prices.filter((p) => p.asOf >= '2026-06-01') });

  it('reads «—» in muted on both tiles, over «немає з чим порівняти в цьому періоді»', async () => {
    await open(late(), 'UAH', true, '3m');
    const [gain, totalReturn] = tiles();
    for (const t of [gain, totalReturn]) {
      expect(t.value.textContent, t.label!).toBe('—');
      expect(t.value.className, t.label!).toContain('text-muted');
      expect(t.sub.textContent!.startsWith(uk.period.noComparison), t.label!).toBe(true);
      expect(t.sub.className, t.label!).toContain('text-muted');
      expect(t.value.textContent! + t.sub.textContent!, t.label!).not.toContain('0,00');
    }
    expect(totalReturn.sub.textContent).not.toContain('XIRR');
  });

  it('reads «—» then the same words on the hero’s change row, with no figure and no %', async () => {
    await open(late(), 'UAH', true, '3m');
    const { change } = hero();
    expect(change.textContent).toBe(`— ${uk.period.noComparison}`);
    expect(change.textContent).not.toContain('0,00');
    expect(change.textContent).not.toContain('%');
    expect((change.firstElementChild as HTMLElement).className).toContain('text-muted');
  });

  it('keeps a signed figure at the full history, where nothing was held before it opens', async () => {
    await open(late(), 'UAH', true, 'all');
    const [gain] = tiles();
    expect(gain.value.textContent).toMatch(/^[+−]/);
    expect(hero().change.textContent).toMatch(/^[+−]/);
  });
});

describe('the four tiles under «Показники»', () => {
  it('are today’s four figures, in today’s order, each value its ₴ apart', async () => {
    await open(seedRows());
    const ov = uk.analytics.overview;
    const got = tiles();
    expect(got.map((t) => t.label)).toEqual([
      ov.capitalGain,
      ov.totalReturnNet,
      ov.depositedReinvested,
      ov.freeCash,
    ]);
    for (const t of got) {
      expect(t.value.querySelectorAll('.text-unit'), t.label!).toHaveLength(1);
      expect(t.value.className, t.label!).toMatch(/(?:^|\s)text-display-tile(?:\s|$)/);
      expect(t.value.className, t.label!).toContain('max-md:text-kpi');
    }
  });

  it('keep the XIRR line under the total return', async () => {
    const o = overviewOf(seedRows());
    expect(o.portfolioXirr).not.toBeNull();
    await open(seedRows());
    const [, totalReturn, deposited, cash] = tiles();
    const line = o.xirrExtrapolated
      ? uk.period.portfolioXirrAnn(f.pct(o.portfolioXirr!))
      : uk.period.portfolioXirr(f.pct(o.portfolioXirr!));
    expect(totalReturn.sub.textContent).toContain(line);
    for (const other of [deposited, cash]) expect(other.sub.textContent).not.toMatch(/XIRR/);
  });

  describe('with a figure wider than its tile (wave 31)', () => {
    // jsdom lays nothing out: the grid's width, its gap, the tiles' padding and each ruler
    // figure's width are answered here, the ruler's by the role it is drawn at.
    const realStyle = window.getComputedStyle.bind(window);
    let gridWidth = 0;
    function lay(width: number, widths: Record<string, number>) {
      gridWidth = width;
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: Element,
      ) {
        const role = (this as HTMLElement).dataset?.role;
        const width = role
          ? widths[role]
          : this.classList.contains('xl:grid-cols-4')
            ? gridWidth
            : 0;
        return {
          width,
          height: 0,
          top: 0,
          left: 0,
          right: width,
          bottom: 0,
          x: 0,
          y: 0,
        } as DOMRect;
      });
      const isGrid = (el: Element | null) => !!el?.classList.contains('xl:grid-cols-4');
      vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) =>
        isGrid(el)
          ? ({ columnGap: '14px' } as CSSStyleDeclaration)
          : isGrid(el.parentElement)
            ? ({ paddingLeft: '17px', paddingRight: '17px' } as CSSStyleDeclaration)
            : realStyle(el, pseudo),
      );
    }
    afterEach(() => vi.restoreAllMocks());

    it('steps the four values down to kpi together where seven digits overflow 30 (1280)', async () => {
      lay(920, { 'display-tile': 217.8, kpi: 159.71, h3: 123.42 });
      await open(seedRows());
      await waitFor(() => expect(tiles()[0].value.className).toMatch(/(?:^|\s)text-kpi(?:\s|$)/));
      for (const t of tiles()) {
        expect(t.value.className, t.label!).toMatch(/(?:^|\s)text-kpi(?:\s|$)/);
        expect(t.value.className, t.label!).not.toContain('text-display-tile');
      }
      expect((tiles()[0].tile.parentElement as HTMLElement).style.gridTemplateColumns).toBe('');
    });

    it('drops to one column past h3, the size decided again from the top', async () => {
      // Two columns hold 419 each, too few for h3; one holds 886, enough for kpi.
      lay(920, { 'display-tile': 900, kpi: 880, h3: 600 });
      await open(seedRows());
      const grid = () => tiles()[0].tile.parentElement as HTMLElement;
      await waitFor(() =>
        expect(grid().style.gridTemplateColumns).toBe('repeat(1, minmax(0, 1fr))'),
      );
      for (const t of tiles())
        expect(t.value.className, t.label!).toMatch(/(?:^|\s)text-kpi(?:\s|$)/);
    });

    it('decides again when the grid widens: the rail collapsing at 1280 brings back 30', async () => {
      const observed: ResizeObserverCallback[] = [];
      const before = globalThis.ResizeObserver;
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(callback: ResizeObserverCallback) {
            observed.push(callback);
          }
          observe() {}
          unobserve() {}
          disconnect() {}
        },
      );
      try {
        lay(920, { 'display-tile': 217.8, kpi: 159.71, h3: 123.42 });
        await open(seedRows());
        await waitFor(() => expect(tiles()[0].value.className).toMatch(/(?:^|\s)text-kpi(?:\s|$)/));
        gridWidth = 1124;
        act(() => observed.forEach((callback) => callback([], {} as ResizeObserver)));
        await waitFor(() =>
          expect(tiles()[0].value.className).toMatch(/(?:^|\s)text-display-tile(?:\s|$)/),
        );
      } finally {
        vi.stubGlobal('ResizeObserver', before);
      }
    });
  });

  it('keep the cash-short chip under «Вільні кошти» when the cash is short, and nowhere when it is not', async () => {
    const seed = seedRows();
    await open(seed);
    expect(tiles()[3].sub.textContent).not.toContain(uk.analytics.cashShort);
    cleanup();

    const short = {
      ...seed,
      transactions: [
        ...seed.transactions,
        { id: 'w9', date: TODAY, type: 'withdrawal', assetId: '', amount: 100 } as Transaction,
      ],
    };
    expect(overviewOf(short).cashShort).toBe(true);
    await open(short);
    const got = tiles();
    expect(got[3].sub.textContent).toContain(uk.analytics.cashShort);
    for (const t of got.slice(0, 3))
      expect(t.sub.textContent).not.toContain(uk.analytics.cashShort);
  });
});
