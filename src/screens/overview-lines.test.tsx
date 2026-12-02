// @vitest-environment jsdom
// /overview's «Активи» rows each carry a word-sized value line (shell.md § Page, H3;
// open-values-shell-controls.md item 9): the asset's served series from its first point, in its
// hue, a gap where the series holds no value, and decoration beside figures that already read.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, waitFor } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import { makeFormat } from '@quirenote/core/money';
import type { PeriodOption } from '@quirenote/core/period';
import { buildSeedBackup } from '@quirenote/core/seed';
import type { Asset, ColorKey, Transaction } from '@quirenote/core/types';
import type { AssetValuePoint } from '@quirenote/core/view/balances';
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
const served = (rows: Rows) =>
  viewBody({
    assets: rows.assets,
    transactions: rows.transactions,
    userPrices: rows.prices,
    archiveRows: [],
    paymentDates: [],
    today: TODAY,
    fx: undefined,
  }).view;
/** The asset's served series from the first day that holds its value. */
const lineOf = (byAsset: AssetValuePoint[], id: string) => {
  const first = byAsset.findIndex((p) => Object.hasOwn(p, id));
  return first < 0 ? [] : byAsset.slice(first);
};

let api: FakeApi;
vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => api.fetch(input, init));
vi.mock('../components/charts/YieldLines', () => ({ YieldLines: () => null }));
vi.mock('../components/charts/CapitalArea', () => ({ CapitalArea: () => null }));
// What each row hands its line, read off the chart's props: jsdom draws no chart to read.
const lines = new Map<string, { data: AssetValuePoint[]; colorKey: ColorKey }>();
vi.mock('../components/charts/AssetLine', () => ({
  AssetLine: ({
    data,
    dataKey,
    colorKey,
  }: {
    data: AssetValuePoint[];
    dataKey: string;
    colorKey: ColorKey;
  }) => {
    lines.set(dataKey, { data, colorKey });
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
  lines.clear();
  useSettings.setState(useSettings.getInitialState(), true);
});

async function open(rows: Rows, period: PeriodOption = 'all') {
  api = fakeApi(rows, { today: TODAY });
  api.settings = JSON.stringify({ period });
  useSettings.setState({ period });
  const client = new QueryClient();
  const router = createMemoryRouter(routes, { initialEntries: ['/overview'] });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(document.querySelector('main [data-asset-line]')).not.toBeNull());
}

/** Each «Активи» row's line box, keyed by the asset its line draws. */
function boxes(rows: Rows) {
  const all = [...document.querySelectorAll<HTMLElement>('main [data-asset-line]')];
  return new Map(rows.assets.map((a) => [a.id, all.find((b) => b.dataset.assetLine === a.id)]));
}

describe('the asset rows’ lines', () => {
  it.each(['all', '1m'] as const)(
    'each row draws its asset’s series from its first point, in its hue, under %s',
    async (period) => {
      const rows = seedRows();
      const { balances } = served(rows);
      await open(rows, period);
      const box = boxes(rows);
      for (const a of rows.assets) {
        expect(box.get(a.id), a.name).toBeDefined();
        const line = lines.get(a.id)!;
        expect(line.colorKey).toBe(a.colorKey);
        expect(line.data).toEqual(lineOf(balances.byAsset, a.id));
        expect(line.data.length).toBeGreaterThan(1);
        expect(Object.hasOwn(line.data[0], a.id)).toBe(true);
      }
      // The seed's first purchases, as literals: the cut starts each line at its own.
      expect(rows.assets.map((a) => lines.get(a.id)!.data[0].date)).toEqual([
        '2026-02-03',
        '2026-02-03',
        '2026-02-05',
        '2026-06-02',
      ]);
      expect(lines.get(rows.assets[3].id)!.data.at(-1)!.date).toBe(balances.byAsset.at(-1)!.date);
    },
  );

  // From md the line shows only where the card holds the rows beside it; below md it always
  // ends the name's line. jsdom runs no container query, so the contract is the classes.
  it('shows the line from md only where the card is wide enough to hold it', async () => {
    const rows = seedRows();
    await open(rows);
    for (const box of boxes(rows).values()) {
      const classes = box!.className.split(/\s+/);
      for (const c of ['hidden', 'max-md:block', '@min-[600px]:block'])
        expect(classes).toContain(c);
      expect(box!.closest('.\\@container')).not.toBeNull();
    }
  });

  it('an asset with no point yet draws no line, and its row keeps its place', async () => {
    const seed = seedRows();
    const [unpriced] = seed.assets.slice(-1);
    const rows = { ...seed, prices: seed.prices.filter((p) => p.assetId !== unpriced.id) };
    await open(rows);
    const box = boxes(rows);
    expect(box.get(unpriced.id)).toBeDefined();
    expect(box.get(unpriced.id)!.parentElement!.textContent).toContain(unpriced.name);
    expect(lines.get(unpriced.id)!.data).toEqual([]);
    expect(document.querySelectorAll('main [data-asset-line]')).toHaveLength(rows.assets.length);
  });

  it('a day with no value is a gap in the line, not a 0', async () => {
    // A price carries forward, so a served day goes without a value only where the position
    // cannot be counted: here from a buy stored without its units, on 01.04.
    const seed = seedRows();
    const buy = seed.transactions.find((t) => t.type === 'buy')!;
    const rows = {
      ...seed,
      transactions: [
        ...seed.transactions,
        { ...buy, id: 'unitless', date: '2026-04-01', amount: 1000, quantity: undefined },
      ],
    };
    await open(rows);
    const data = lines.get(buy.assetId)!.data;
    expect(Object.hasOwn(data[0], buy.assetId)).toBe(true);
    const pending = data.filter((p) => p.date >= '2026-04-01');
    expect(pending.length).toBeGreaterThan(0);
    for (const p of pending) expect(Object.hasOwn(p, buy.assetId)).toBe(false);
  });

  it('leaves the row’s text as it was: the name, the share, the value and the yield', async () => {
    const rows = seedRows();
    const { overview } = served(rows).periods.all;
    await open(rows);
    const box = boxes(rows);
    for (const r of overview.rows) {
      const line = box.get(r.asset.id)!;
      expect(line.getAttribute('aria-hidden')).toBe('true');
      expect(line.textContent).toBe('');
      expect(line.parentElement!.textContent).toBe(
        `${r.asset.name}${uk.asset.yieldShort[r.asset.yieldType]} · ${f.pctPlain(r.share!)}` +
          `${f.money(r.value!)}${f.pct(r.yield!)}`,
      );
    }
  });
});
