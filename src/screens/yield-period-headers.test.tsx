// @vitest-environment jsdom
// /yield's headers follow the period (loading-and-compositions.md § Перенесено): under a window the
// basis column holds the value at the window's open plus what was bought inside, so «Вкладено, ₴» and
// «Δ загалом» would misname it. The record card's `dt`s are the `th`s, character for character.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createMemoryRouter } from 'react-router';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import type { PeriodOption } from '@quirenote/core/period';
import { buildSeedBackup } from '@quirenote/core/seed';
import type { Asset, Transaction } from '@quirenote/core/types';
import { RouterProvider } from '../__fixtures__/router';
import { fakeApi, type FakeApi } from '../__fixtures__/fake-api';
import { en, uk } from '../i18n/messages';

const SEED = buildSeedBackup('2026-07-28T12:00:00');
let api: FakeApi;
vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => api.fetch(input, init));
vi.mock('../components/charts/YieldLines', () => ({ YieldLines: () => null }));
// jsdom scrolls nothing: the table's box is shown as the plain div it holds.
vi.mock('../components/ui/Scroller', () => ({
  Scroller: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
vi.stubGlobal('__APP_VERSION__', '0.0.0');
// Desktop unless a test moves it, before the screen mounts.
const breakpoint = { desktop: true };
vi.stubGlobal('matchMedia', (query: string) => ({
  // A getter: the app holds one MediaQueryList and reads it on every render.
  get matches() {
    return query.includes('min-width') && breakpoint.desktop;
  },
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
  breakpoint.desktop = true;
  useSettings.setState(useSettings.getInitialState(), true);
});

/** Opens /yield and answers the words that head its columns: the `th`s, or the cards' `dt`s. */
async function headers(period: PeriodOption, language: 'uk' | 'en' = 'uk'): Promise<string[]> {
  api = fakeApi(
    {
      assets: SEED.assets as Asset[],
      transactions: SEED.transactions as Transaction[],
      prices: SEED.prices,
    },
    { today: '2026-07-28' },
  );
  // The period and the language are the account's: the view's answer overwrites the device's copy.
  api.settings = JSON.stringify({ period, language });
  useSettings.setState({ period, language });
  const router = createMemoryRouter(routes, { initialEntries: ['/yield'] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  const selector = breakpoint.desktop ? 'main thead th' : 'main dt';
  return waitFor(
    () => {
      expect(document.querySelector('main [aria-busy="true"]')).toBeNull();
      const found = [...document.querySelectorAll(selector)].map((el) => el.textContent ?? '');
      expect(found.length).toBeGreaterThan(1);
      return found;
    },
    { timeout: 3_000 },
  );
}

const windowed = [uk.analytics.periodBase, uk.analytics.deltaPeriod];
const fullHistory = [uk.analytics.invested, uk.analytics.deltaTotal];

describe('on a table, at md and up', () => {
  it.each(['1m', '3m', '12m', 'ytd'] as const)(
    'reads the windowed pair under «%s», and neither of the full history’s',
    async (period) => {
      const got = await headers(period);
      expect(got).toEqual(expect.arrayContaining(windowed));
      for (const word of fullHistory) expect(got).not.toContain(word);
    },
  );

  it('reads the full history’s pair at «Від початку», and neither windowed one', async () => {
    const got = await headers('all');
    expect(got).toEqual(expect.arrayContaining(fullHistory));
    for (const word of windowed) expect(got).not.toContain(word);
  });

  it('keeps the other columns’ words under a window', async () => {
    const got = await headers('3m');
    expect(got).toEqual(
      expect.arrayContaining([
        uk.analytics.asset,
        uk.analytics.valueNow,
        uk.analytics.annualized,
        uk.analytics.totalReturn,
        uk.analytics.vsExpected,
      ]),
    );
  });
});

describe('on a record card, below md', () => {
  it('reads the windowed pair in its `dt`s under «3 місяці»', async () => {
    breakpoint.desktop = false;
    const got = await headers('3m');
    expect(got).toEqual(expect.arrayContaining(windowed));
    for (const word of fullHistory) expect(got).not.toContain(word);
  });

  it('reads the full history’s pair in its `dt`s at «Від початку»', async () => {
    breakpoint.desktop = false;
    const got = await headers('all');
    expect(got).toEqual(expect.arrayContaining(fullHistory));
    for (const word of windowed) expect(got).not.toContain(word);
  });
});

describe('in English', () => {
  it('reads «Period base, ₴» and «Δ over period» under a window', async () => {
    const got = await headers('3m', 'en');
    expect(en.analytics.periodBase).toBe('Period base, ₴');
    expect(en.analytics.deltaPeriod).toBe('Δ over period');
    expect(got).toEqual(
      expect.arrayContaining([en.analytics.periodBase, en.analytics.deltaPeriod]),
    );
  });

  it('reads «Invested, ₴» and «Δ total» at the full history', async () => {
    const got = await headers('all', 'en');
    expect(got).toEqual(expect.arrayContaining([en.analytics.invested, en.analytics.deltaTotal]));
  });
});

describe('in Ukrainian', () => {
  it('words the pair «База періоду, ₴» and «Δ за період»', () => {
    expect(uk.analytics.periodBase).toBe('База періоду, ₴');
    expect(uk.analytics.deltaPeriod).toBe('Δ за період');
  });
});
