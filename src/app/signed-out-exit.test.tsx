// @vitest-environment jsdom
// The signed-out shell takes the route change's motion (`open-values-shell-controls.md` § Signed,
// item 7): its routes leave through the exit and their blocks enter, and an answer that stands in
// place of the route arrives the same way.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RouterProvider } from '../__fixtures__/router';
import { fakeApi, ME_EMAIL, ME_USER_ID, type FakeApi } from '../__fixtures__/fake-api';
import { recordExits } from '../__fixtures__/exits';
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
const { session, showAnswer } = await import('../auth/app');

let exits: ReturnType<typeof recordExits>;
beforeEach(async () => {
  api = fakeApi({}, { today: '2026-07-28' });
  api.claims = { sub: ME_USER_ID, email: ME_EMAIL };
  await session.respond({});
  exits = recordExits();
});
afterEach(() => {
  cleanup();
  showAnswer(undefined);
  exits.restore();
  vi.restoreAllMocks();
});

async function open(path: string) {
  const client = new QueryClient();
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const view = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(client.isFetching()).toBe(0));
  return { page: view.container, router };
}

const heading = (root: ParentNode) => root.querySelector('h1')?.textContent;

describe('a signed-out route change', () => {
  it('fades the leaving page out, and the next page’s blocks rise in', async () => {
    const { page, router } = await open('/privacy');
    await act(() => router.navigate('/terms'));
    await waitFor(() => expect(heading(page)).toBe(uk.terms.title));
    expect(exits.exits).toHaveLength(1);
    expect(exits.exits[0]).toContain(uk.privacy.title);
    expect(exits.entered.some((block) => block.includes(uk.terms.title))).toBe(true);
  });

  it('runs the same exit on Back', async () => {
    const { page, router } = await open('/privacy');
    await act(() => router.navigate('/terms'));
    await act(() => router.navigate(-1));
    await waitFor(() => expect(heading(page)).toBe(uk.privacy.title));
    expect(exits.exits.map((left) => left.includes(uk.terms.title))).toEqual([false, true]);
  });
});

describe('an answer in place of the route', () => {
  it('arrives through the exit, the route it replaced leaving', async () => {
    const { page } = await open('/privacy');
    act(() => showAnswer({ answer: 'pending', email: ME_EMAIL }));
    await waitFor(() => expect(heading(page)).not.toBe(uk.privacy.title));
    expect(exits.exits).toHaveLength(1);
    expect(exits.exits[0]).toContain(uk.privacy.title);
    expect(page.querySelector('.animate-in')).toBeNull();
  });

  it('stays one screen while the route under it changes, leaving and entering nothing', async () => {
    const { page, router } = await open('/privacy');
    act(() => showAnswer({ answer: 'pending', email: ME_EMAIL }));
    await waitFor(() => expect(heading(page)).not.toBe(uk.privacy.title));
    const answer = heading(page);
    await act(() => router.navigate('/terms'));
    expect(heading(page)).toBe(answer);
    expect(exits.exits).toHaveLength(1);
  });
});
