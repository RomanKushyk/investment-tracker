// @vitest-environment jsdom
// A new account's /overview opens on the first look (empty-loading-error.md § Signed, F2, with
// wave 26's linked steps): one labelled card above the hero, gone with the first asset, storing
// nothing and offering no dismiss. Rendered through the real router over a fake of the user API.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterAll, afterEach, expect, it, vi } from 'vitest';

import { buildSeedBackup } from '@quirenote/core/seed';
import type { Asset, Transaction } from '@quirenote/core/types';
import { RouterProvider } from '../__fixtures__/router';
import { fakeApi, ME_EMAIL, ME_USER_ID, type FakeApi } from '../__fixtures__/fake-api';
import { uk } from '../i18n/messages';

let api: FakeApi;
vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => api.fetch(input, init));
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

afterEach(() => {
  cleanup();
  kept.clear();
  sessionStorage.clear();
  useSettings.setState(useSettings.getInitialState(), true);
});

const SEED = buildSeedBackup('2026-07-28T12:00:00');

// The signed copy, verbatim: the dictionary is what is under test.
const TITLE = 'Почніть з першого активу';
const LEAD =
  'Додайте облігацію чи фонд — і тут з’являться ваш капітал, дохідність і найближчі виплати.';
const STEPS = [
  [
    'Додайте актив',
    'Облігацію ОВДП чи фонд Inzhur, на екрані «Портфель».',
    '/portfolio',
    'lucide-table',
  ],
  [
    'Запишіть купівлю',
    'Скільки одиниць і за якою ціною, на екрані «Транзакції».',
    '/transactions',
    'lucide-arrow-down-up',
  ],
  [
    'Збережіть перше котирування',
    'З нього почнуться графіки й дохідність.',
    '/',
    'lucide-calendar-days',
  ],
] as const;
const ACTION = 'Додати перший актив';

async function open(rows: Parameters<typeof fakeApi>[0]) {
  api = fakeApi(rows, { today: '2026-07-28' });
  api.claims = { sub: ME_USER_ID, email: ME_EMAIL };
  api.settings = JSON.stringify({ language: 'uk' });
  await session.respond({});
  const client = new QueryClient();
  const router = createMemoryRouter(routes, { initialEntries: ['/overview'] });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
    expect(document.querySelector('[data-hero]')).not.toBeNull();
  });
}

const firstLook = () => screen.queryByRole('region', { name: TITLE });

it('with no asset, one labelled card above the hero: the lead, three linked steps and one action', async () => {
  await open({});
  const card = firstLook();
  expect(card).not.toBeNull();
  expect(screen.getAllByRole('region', { name: TITLE })).toHaveLength(1);
  expect(within(card!).getByRole('heading', { name: TITLE }).tagName).toBe('H2');
  expect(card!.textContent).toContain(LEAD);

  // Numbered: an ordered list whose items are each one link to the step's screen.
  const list = within(card!).getByRole('list');
  expect(list.tagName).toBe('OL');
  const items = within(list).getAllByRole('listitem');
  expect(items).toHaveLength(3);
  STEPS.forEach(([title, line, to, glyph], i) => {
    const links = within(items[i]).getAllByRole('link');
    expect(links, title).toHaveLength(1);
    expect(links[0].getAttribute('href'), title).toBe(to);
    expect(links[0].textContent, title).toContain(title);
    expect(links[0].textContent, title).toContain(line);
    // The step's screen's nav glyph, as the sidebar draws it (nav-glyphs.test.ts pins the table).
    const glyphs = [...links[0].querySelectorAll('svg')].map((s) => s.getAttribute('class') ?? '');
    expect(
      glyphs.some((c) => c.split(/\s+/).includes(glyph)),
      title,
    ).toBe(true);
  });

  // One primary action, outside the list, to /portfolio.
  const outside = within(card!)
    .getAllByRole('link')
    .filter((a) => !list.contains(a));
  expect(outside.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
    [ACTION, '/portfolio'],
  ]);

  // Between the header and the hero, and the empty cards still below.
  const follows = (a: Node, b: Node) =>
    !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  expect(follows(screen.getByRole('heading', { level: 1 }), card!)).toBe(true);
  expect(follows(card!, document.querySelector('[data-hero]')!)).toBe(true);
  expect(screen.getByText(uk.assets.empty)).toBeTruthy();
});

it('offers no dismiss control', async () => {
  await open({});
  expect(within(firstLook()!).queryAllByRole('button')).toEqual([]);
});

it('goes with the first asset, bought or not, and the seed has none', async () => {
  // An asset added and nothing recorded: the total is still zero, but the account holds an asset.
  await open({ assets: [SEED.assets[0] as Asset] });
  expect(firstLook()).toBeNull();
  cleanup();

  await open({
    assets: SEED.assets as Asset[],
    transactions: SEED.transactions as Transaction[],
    prices: SEED.prices,
  });
  expect(firstLook()).toBeNull();
});

// Browser storage as the page leaves it: every local key and value, and the session's keys.
const stored = () => ({
  local: [...kept.entries()].sort(),
  session: Object.keys(sessionStorage).sort(),
});

it('stores nothing to show or hide it: no write and no browser storage of its own', async () => {
  await open({ assets: [SEED.assets[0] as Asset] });
  const without = stored();
  cleanup();
  kept.clear();
  sessionStorage.clear();
  useSettings.setState(useSettings.getInitialState(), true);

  await open({});
  expect(firstLook()).not.toBeNull();
  expect(stored()).toEqual(without);
  expect(api.seen.filter((r) => r.method !== 'GET').map((r) => `${r.method} ${r.path}`)).toEqual(
    [],
  );
});
