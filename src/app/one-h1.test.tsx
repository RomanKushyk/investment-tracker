// @vitest-environment jsdom
// Every route has one `<h1>`, its title, so a section `<h2>` sits under it and a route change has
// one heading to move focus to, and no heading under it skips a level. A dialog's title is not
// the page's.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { createMemoryRouter, type RouteObject } from 'react-router';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
// Below md a screen draws its own branch (cards for tables), so both are walked.
const breakpoint = { desktop: true };
vi.stubGlobal('matchMedia', (query: string) => ({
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
const { SessionGate } = await import('./SessionGate');
const { session, showAnswer } = await import('../auth/app');

/** Each route's title, by the path that opens it; `*` is opened as `/nope`. */
const TITLES: Record<string, string> = {
  '/': uk.screen.dailyQuotes.title,
  '/transactions': uk.screen.transactions.title,
  '/overview': uk.screen.overview.title,
  '/balances': uk.screen.balances.title,
  '/payouts': uk.screen.payouts.title,
  '/yield': uk.screen.yield.title,
  '/attributes': uk.screen.attributes.title,
  '/seasonality': uk.screen.seasonality.title,
  '/portfolio': uk.screen.portfolio.title,
  '/allocation': uk.screen.allocation.title,
  '/settings': uk.screen.settings.title,
  '/admin/archive': uk.screen.archive.title,
  '/admin/users': uk.screen.users.title,
  '/profile': uk.profile.title,
  '/nope': uk.boundary.notFound.title,
  '/sign-in': uk.auth.signIn.title,
  '/apply': uk.auth.apply.title,
  '/auth/callback': uk.auth.signingIn,
  '/privacy': uk.privacy.title,
  '/terms': uk.terms.title,
};

/** Every path the route table opens, and whether it sits behind the session's gate. */
function paths(list: RouteObject[], base = '', gated = false): { path: string; gated: boolean }[] {
  return list.flatMap((route) => {
    const behind = gated || (route.element as { type?: unknown } | undefined)?.type === SessionGate;
    const here = route.path === '*' ? '/nope' : route.path ? `${base}/${route.path}` : base;
    const own =
      route.index || (route.path && !route.children) ? [{ path: here || '/', gated: behind }] : [];
    return [...own, ...paths(route.children ?? [], here, behind)];
  });
}
const ALL = paths(routes);

// The seed, and for the super-admin an applicant, so every card title a screen draws is there to be
// ranked. The archive panels draw none.
const SEED = buildSeedBackup('2026-07-28T12:00:00');

beforeEach(async () => {
  api = fakeApi(
    {
      assets: SEED.assets as Asset[],
      transactions: SEED.transactions as Transaction[],
      prices: SEED.prices,
    },
    { today: '2026-07-28' },
  );
  api.claims = { sub: ME_USER_ID, email: ME_EMAIL };
  await session.respond({});
});
afterEach(() => {
  cleanup();
  showAnswer(undefined);
  breakpoint.desktop = true;
});

async function open(path: string, { settle = true } = {}) {
  const client = new QueryClient();
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  if (settle) {
    await waitFor(
      () => {
        expect(client.isFetching()).toBe(0);
        expect(document.querySelector('[aria-busy="true"]')).toBeNull();
      },
      { timeout: 3_000 },
    );
  }
  return router;
}

const titles = () => [...document.querySelectorAll('h1')].map((h) => h.textContent);
/** Every heading that ranks more than one below the one before it, as "h1 → h3 «text»". */
const skips = () => {
  const ranked = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')];
  return ranked.flatMap((h, i) => {
    const level = Number(h.tagName[1]);
    const before = i === 0 ? 0 : Number(ranked[i - 1].tagName[1]);
    return level > before + 1 ? [`h${before} → h${level} «${h.textContent}»`] : [];
  });
};

it('names a title for every route the table holds', () => {
  expect(ALL.map((p) => p.path).sort()).toEqual(Object.keys(TITLES).sort());
});

describe.each([
  ['at md and up', true],
  ['below md', false],
])('signed in, %s', (_, desktop) => {
  it.each(ALL.filter((p) => p.gated || p.path === '/privacy' || p.path === '/terms'))(
    '$path has one h1, its title, a route change can land on, and no heading under it skips a level',
    async ({ path }) => {
      breakpoint.desktop = desktop;
      if (path.startsWith('/admin/')) {
        api.role = 'super_admin';
        api.users = [
          {
            id: '00000000-0000-4000-8000-000000000002',
            email: 'applicant@example.com',
            status: 'pending',
            appliedAt: '2026-07-27T09:00:00.000000Z',
            decidedAt: null,
          },
        ];
      }
      await open(path);
      await waitFor(() => expect(titles()).toEqual([TITLES[path]]));
      expect(skips()).toEqual([]);
      // `focus()` on an h1 without it does nothing, so a route change would leave focus on body.
      expect(document.querySelector('h1')!.getAttribute('tabindex'), 'no route change lands').toBe(
        '-1',
      );
    },
  );
});

describe.each([
  ['at md and up', true],
  ['below md', false],
])('signed out, %s', (_, desktop) => {
  it.each(ALL.filter((p) => !p.gated && p.path !== '/auth/callback'))(
    '$path has one h1, its title, and no heading under it skips a level',
    async ({ path }) => {
      breakpoint.desktop = desktop;
      await session.signOut();
      await open(path);
      await waitFor(() => expect(titles()).toEqual([TITLES[path]]));
      expect(skips()).toEqual([]);
    },
  );
});

describe('signed out, the callback and an answer', () => {
  // Its title shows while the relay redeems Google's code; with no code it then leaves.
  it('/auth/callback has one h1, its title, while it redeems', async () => {
    await session.signOut();
    await open('/auth/callback', { settle: false });
    expect(titles()).toEqual([TITLES['/auth/callback']]);
  });

  it('an answer in place of a route has one h1, its title', async () => {
    showAnswer({ answer: 'pending', email: ME_EMAIL });
    await open('/settings');
    await waitFor(() => expect(titles()).toEqual([uk.auth.pending.title]));
  });
});

describe('a dialog over a route', () => {
  it.each([
    [
      'the re-authentication',
      uk.profile.signOutEverywhere.open,
      uk.profile.signOutEverywhere.confirm.title,
    ],
    ['the delete', uk.profile.deleteAccount.open, uk.profile.deleteAccount.confirm.title],
  ])(
    '%s dialog titles itself with an h2, and the page keeps its one h1',
    async (_, press, title) => {
      await open('/profile');
      const button = await waitFor(() => {
        const found = [...document.querySelectorAll('button')].find((b) => b.textContent === press);
        expect(found).toBeDefined();
        return found!;
      });
      await act(async () => void fireEvent.click(button));
      const dialog = await waitFor(() => {
        const found = document.querySelector('[role="alertdialog"]');
        expect(found).not.toBeNull();
        return found!;
      });
      expect(dialog.querySelector('h1')).toBeNull();
      expect(dialog.querySelector('h2')?.textContent).toBe(title);
      expect(titles()).toEqual([uk.profile.title]);
    },
  );
});
