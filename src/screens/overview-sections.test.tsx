// @vitest-environment jsdom
// /overview's sections are headings under the screen's title: «Показники», «Активи», «Виплати»,
// each a glyph then its label (shell.md § Page, Sections).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, waitFor } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';

import { RouterProvider } from '../__fixtures__/router';
import { fakeApi, ME_EMAIL, ME_USER_ID, type FakeApi } from '../__fixtures__/fake-api';
import { en, uk } from '../i18n/messages';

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
