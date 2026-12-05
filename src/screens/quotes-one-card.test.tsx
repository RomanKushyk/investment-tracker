// @vitest-environment jsdom
// The daily quotes are ONE glass card of rows (tables.md § Signed, Q2): each row nested at r16
// inside the card's 8 px, every second tinted, and an offer line stays inside its row's tint.
// Rendered through the real router over a fake of the user API, as a reader opens `/`.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, waitFor } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import { buildSeedBackup, SEED_ASSETS } from '@quirenote/core/seed';
import type { Asset, Transaction } from '@quirenote/core/types';
import { RouterProvider } from '../__fixtures__/router';
import { fakeApi } from '../__fixtures__/fake-api';
import { uk } from '../i18n/messages';

const SEED = buildSeedBackup('2026-07-28T12:00:00');
const api = fakeApi(
  {
    assets: SEED.assets as Asset[],
    transactions: SEED.transactions as Transaction[],
    prices: SEED.prices,
  },
  { today: '2026-07-28' },
);
vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => api.fetch(input, init));
vi.mock('../components/charts/YieldLines', () => ({ YieldLines: () => null }));
vi.mock('../components/charts/BalancesArea', () => ({ BalancesArea: () => null }));
vi.mock('../components/charts/PayoutsBars', () => ({ PayoutsBars: () => null }));

const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
vi.stubGlobal('__APP_VERSION__', '0.0.0');
// The wide shell: every `min-width` query matches.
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
  globalThis.ResizeObserver ??
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
);
afterAll(() => vi.unstubAllGlobals());
afterEach(cleanup);

const { routes } = await import('../routes');
const { QuoteRow } = await import('./daily-quotes/QuoteRow');

const classes = (el: Element) => el.getAttribute('class')?.split(/\s+/) ?? [];

/** A quote's row: the element that pads it, whatever surface it is drawn on. */
const rowOf = (input: Element) => input.closest('[class~="py-3.5"]')!;

/** The words of an offer button before its value: the button's copy takes the number last. */
const wordsOf = (copy: (value: string) => string) => copy('').replace(/\s*\?$/, '');

/** `/` once its view has answered: the four quote inputs, and the glass card that holds them. */
async function mountQuotes() {
  const router = createMemoryRouter(routes, { initialEntries: ['/'] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  const inputs = await waitFor(
    () => {
      expect(document.querySelector('main [aria-busy="true"]')).toBeNull();
      const found = [...document.querySelectorAll<HTMLInputElement>('main input[id^="quote-"]')];
      expect(found).toHaveLength(4);
      return found;
    },
    { timeout: 3_000 },
  );
  const card = inputs[0].closest('.glass') as HTMLElement;
  return { inputs, card };
}

describe('on /, the daily quotes', () => {
  it('hold the four quote rows in one glass card, nested at r16, every second tinted', async () => {
    const { inputs, card } = await mountQuotes();
    expect(new Set(inputs.map((input) => input.closest('.glass'))).size).toBe(1);
    expect(classes(card)).toEqual(expect.arrayContaining(['rounded-3xl', 'p-2']));
    const rows = [...card.children];
    expect(rows).toHaveLength(4);
    rows.forEach((row, i) => {
      expect(row.parentElement).toBe(card);
      expect(classes(row)).toEqual(
        expect.arrayContaining(['rounded-2xl', 'px-5', 'py-3.5', 'even:bg-ink/3']),
      );
      expect(classes(row)).not.toContain('glass');
      expect(row.contains(inputs[i])).toBe(true);
    });
  });

  it('keeps an accrual offer inside its row', async () => {
    const { card } = await mountQuotes();
    const suggested = wordsOf(uk.dailyQuotes.useSuggested);
    const offers = [...document.querySelectorAll('main button')].filter((b) =>
      b.textContent?.startsWith(suggested),
    );
    expect(offers).toHaveLength(2);
    for (const offer of offers) {
      expect(card.contains(offer)).toBe(true);
      expect([...card.children].find((row) => row.contains(offer))).toBeDefined();
    }
  });

  it('keeps a fetched offer inside its row’s tint, a row that is not a glass card', () => {
    const asset = SEED_ASSETS.find((a) => a.id === 'ovdp8976')!;
    const { container } = render(
      <QuoteRow
        asset={asset}
        raw="15900,00"
        yesterday={15846.3}
        chip={undefined}
        offer={{ value: 15866.68, stale: false, at: '2026-07-28T09:00:00.000Z' }}
        verdict={undefined}
        suggestion={undefined}
        onChange={vi.fn()}
        onAcceptOffer={vi.fn()}
        onDismissOffer={vi.fn()}
        onAcceptSuggestion={vi.fn()}
        onDismissSuggestion={vi.fn()}
      />,
    );
    const root = container.firstElementChild!;
    const fetched = wordsOf(uk.dailyQuotes.useFetched);
    const offer = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.startsWith(fetched),
    );
    expect(offer).toBeDefined();
    expect(root.contains(offer!)).toBe(true);
    expect(classes(root)).toEqual(expect.arrayContaining(['even:bg-ink/3', 'rounded-2xl']));
    expect(classes(root)).not.toContain('glass');
  });

  it('keeps each row’s inner geometry', async () => {
    const { inputs } = await mountQuotes();
    for (const row of inputs.map(rowOf)) {
      expect(classes(row.firstElementChild!)).toContain('flex-wrap');
      expect(row.querySelectorAll('[class~="size-[48px]"]')).toHaveLength(1);
      expect(row.querySelectorAll('[class~="max-w-[160px]"]')).toHaveLength(1);
      expect(row.querySelectorAll('[class~="w-[52px]"]')).toHaveLength(1);
      expect(classes(row.querySelector('input[id^="quote-"]')!)).toEqual(
        expect.arrayContaining(['h-9', 'rounded-[9px]']),
      );
    }
  });

  it('Tab walks every quote input in row order', async () => {
    const { inputs } = await mountQuotes();
    const rows = inputs.map(rowOf);
    const order = [
      ...document.querySelectorAll<HTMLElement>(
        'main a[href], main button:not([disabled]), main input:not([disabled]), main [tabindex]',
      ),
    ].filter((el) => el.tabIndex >= 0);
    expect(order.filter((el) => el.matches('input[id^="quote-"]'))).toEqual(inputs);
    for (const input of inputs) {
      expect(input.tabIndex).toBe(0);
      expect(input.closest('[inert], [aria-hidden="true"]')).toBeNull();
    }
    // The walk never goes back to an earlier row once it has left it.
    const visited = order
      .map((el) => rows.findIndex((row) => row.contains(el)))
      .filter((i) => i >= 0);
    expect(visited).toEqual([...visited].sort((a, b) => a - b));
    expect(new Set(visited).size).toBe(4);
    for (const el of document.querySelectorAll<HTMLElement>('main [tabindex]')) {
      expect(el.tabIndex).toBeLessThanOrEqual(0);
    }
  });
});
