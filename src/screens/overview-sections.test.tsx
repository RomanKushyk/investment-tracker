// @vitest-environment jsdom
// /overview's sections are headings under the screen's title: «Показники», «Активи», «Виплати»,
// each a glyph then its label (shell.md § Page, Sections).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, waitFor } from '@testing-library/react';
import { createMemoryRouter, MemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';

import { buildSeedBackup } from '@quirenote/core/seed';
import type { Asset, Transaction } from '@quirenote/core/types';
import { RouterProvider } from '../__fixtures__/router';
import { fakeApi, ME_EMAIL, ME_USER_ID, type FakeApi } from '../__fixtures__/fake-api';
import { en, uk } from '../i18n/messages';

const SEED = buildSeedBackup('2026-07-28T12:00:00');

let api: FakeApi;
vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => api.fetch(input, init));
vi.mock('../components/charts/YieldLines', () => ({ YieldLines: () => null }));
vi.mock('../components/charts/CapitalArea', () => ({ CapitalArea: () => null }));
vi.mock('../components/charts/AssetLine', () => ({ AssetLine: () => null }));
const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
vi.stubGlobal('__APP_VERSION__', '0.0.0');
vi.stubGlobal('scrollTo', () => {});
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

const { routes } = await import('../routes');
const { session } = await import('../auth/app');
const { useSettings } = await import('../state/settings');
const { OverviewPlaceholder } = await import('./placeholders');

beforeEach(async () => {
  api = fakeApi({}, { today: '2026-07-28' });
  api.claims = { sub: ME_USER_ID, email: ME_EMAIL };
  await session.respond({});
});
afterEach(() => {
  cleanup();
  useSettings.setState(useSettings.getInitialState(), true);
});

it.each([
  ['uk', uk],
  ['en', en],
] as const)(
  'in %s, the sections are h2s in order, each a glyph then its label',
  async (language, t) => {
    // Signed in, the language is the account's, served on `GET /me`.
    api.settings = JSON.stringify({ language });
    const client = new QueryClient();
    const router = createMemoryRouter(routes, { initialEntries: ['/overview'] });
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    const o = t.analytics.overview;
    const main = await waitFor(() => {
      expect(client.isFetching()).toBe(0);
      expect(document.querySelector('[aria-busy="true"]')).toBeNull();
      const found = document.querySelector('main');
      expect(found?.querySelector('h2')).toBeTruthy();
      return found!;
    });
    // A new account: the first look's title leads, a sibling h2 with no glyph of its own.
    const [firstLook, ...headings] = [...main.querySelectorAll('h2')];
    expect(firstLook.textContent).toBe(o.firstLook.title);
    expect(headings.map((h) => h.textContent)).toEqual([o.figures, o.assets, o.payouts]);
    for (const h of headings) {
      expect(h.firstElementChild?.tagName.toLowerCase(), h.textContent!).toBe('svg');
      expect(h.firstElementChild?.getAttribute('aria-hidden'), h.textContent!).toBe('true');
    }
    // Under the page's one title, and the in-card «Активи» label gone with its heading.
    expect([...document.querySelectorAll('h1')].map((h) => h.textContent)).toEqual([
      t.screen.overview.title,
    ]);
    expect(main.textContent!.split(o.assets)).toHaveLength(2);
  },
);

// A row folds below `md` by the viewport and, from `md`, wherever its card is narrower than one
// line: every `max-md:` class on it carries a twin on the card's width (the card is the
// `@container`), so the two folds are one layout and the card never scrolls its rows sideways.
const FOLD = '@max-[496px]:';
function twinsOf(root: Element) {
  for (const el of [root, ...root.querySelectorAll('*')]) {
    for (const c of el.classList) {
      if (c.startsWith('max-md:')) {
        expect(
          el.classList.contains(FOLD + c.slice('max-md:'.length)),
          `${c} has no card twin`,
        ).toBe(true);
      }
    }
  }
}

it("the «Активи» rows fold by the card's width, as below md", async () => {
  api = fakeApi(
    {
      assets: SEED.assets as Asset[],
      transactions: SEED.transactions as Transaction[],
      prices: SEED.prices,
    },
    { today: '2026-07-28' },
  );
  api.claims = { sub: ME_USER_ID, email: ME_EMAIL };
  const router = createMemoryRouter(routes, { initialEntries: ['/overview'] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(document.querySelectorAll('main [data-asset-line]').length).toBeGreaterThan(0),
  );
  for (const box of document.querySelectorAll('main [data-asset-line]')) {
    const row = box.parentElement!;
    expect(row.closest('.\\@container')).not.toBeNull();
    expect(row.classList).toContain('max-md:flex-wrap');
    expect(row.classList).toContain('@max-[496px]:flex-wrap');
    expect(row.classList).toContain('@max-[496px]:min-w-0');
    expect(box.classList).toContain('@max-[496px]:block');
    expect(box.classList).toContain('@min-[600px]:block');
    twinsOf(row);
  }
});

it('its placeholder folds at the same card width', () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <OverviewPlaceholder />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const heading = [...document.querySelectorAll('h2')].find(
    (h) => h.textContent === uk.analytics.overview.assets,
  )!;
  const rows = heading.nextElementSibling!.querySelectorAll('[data-placeholder-row]');
  expect(rows).toHaveLength(3);
  for (const row of rows) {
    expect(row.closest('.\\@container')).not.toBeNull();
    expect(row.classList).toContain('@max-[496px]:flex-wrap');
    twinsOf(row);
  }
});
