// @vitest-environment jsdom
// Wave 39's legal line, «Конфіденційність · Умови · v» + the version, on every screen
// (rail-and-account-foot.md § Wave 39): under the signed-out card; at md and up at each screen's end
// while the rail is collapsed, and none with the panel open; below md at each screen's end, and on
// /balances between the chart and the rows. It arrives with the screen's content.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { createMemoryRouter, MemoryRouter, type RouteObject } from 'react-router';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildSeedBackup } from '@quirenote/core/seed';
import type { Asset, Transaction } from '@quirenote/core/types';
import { RouterProvider } from '../__fixtures__/router';
import { fakeApi, ME_EMAIL, ME_USER_ID, type FakeApi } from '../__fixtures__/fake-api';
import { uk } from '../i18n/messages';

const VERSION = (
  JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'package.json'), 'utf8')) as {
    version: string;
  }
).version;

// `hold` keeps a path's answer back until the test lets it go.
let api: FakeApi;
const held = new Map<string, Promise<void>>();
const releases: (() => void)[] = [];
vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
  const path = new URL(String(input), 'http://localhost').pathname.replace(/^\/relay/, '');
  await held.get(path);
  return api.fetch(input, init);
});
const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
// The build inlines `package.json`'s version (`vite.config.ts`); the test stands in for it.
vi.stubGlobal('__APP_VERSION__', VERSION);
vi.stubGlobal('scrollTo', () => {});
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
const { useSettings } = await import('../state/settings');
const { queryClient } = await import('../lib/api');
const { AppFailure } = await import('./Boundaries');
const { BalancesPlaceholder } = await import('../screens/placeholders');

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
const IN_SHELL = ALL.filter((p) => p.gated).map((p) => p.path);
const ADMIN = IN_SHELL.filter((p) => p.startsWith('/admin/'));
const USER = IN_SHELL.filter((p) => !p.startsWith('/admin/'));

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
  held.clear();
  releases.splice(0).forEach((release) => release());
  showAnswer(undefined);
  breakpoint.desktop = true;
  useSettings.setState(useSettings.getInitialState(), true);
  queryClient.clear();
});

/** The rail collapsed on the device and on the account, whose answer on load would undo the first. */
function collapse() {
  useSettings.setState({ sidebarCollapsed: true });
  api.settings = JSON.stringify({ sidebarCollapsed: true });
}

/** Opens `path` signed in, then signs out under the shell, which stands signed out on its route, as
 *  it does while a sign-out's page is restored during the logout (`navigation-map.md`). */
async function openSignedOut(path: string) {
  // The app's own client: the sign-out forgets the account there.
  await open(path, { client: queryClient as QueryClient });
  await act(async () => void (await session.signOut()));
}

function hold(path: string): () => void {
  let release!: () => void;
  held.set(path, new Promise<void>((r) => (release = r)));
  releases.push(release);
  return () => {
    held.delete(path);
    release();
  };
}

async function open(
  path: string,
  { settle = true, client = new QueryClient() }: { settle?: boolean; client?: QueryClient } = {},
) {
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
        expect(document.querySelector('h1, [data-legal-line]')).not.toBeNull();
      },
      { timeout: 3_000 },
    );
  }
}

const lines = (root: ParentNode = document) => [...root.querySelectorAll('[data-legal-line]')];
const main = () => document.querySelector('main')!;

/** The one line, read as its links in order and its visible text: an answer's links add a spoken
 *  note of their new tab. */
function readLine(line: Element) {
  const shown = line.cloneNode(true) as Element;
  shown.querySelectorAll('.sr-only').forEach((note) => note.remove());
  return {
    links: [...line.querySelectorAll('a')].map((a) => a.getAttribute('href')),
    text: shown.textContent,
  };
}

/** The line's recipe on every surface: the links in `LEGAL_LINKS` order, then the version as
 *  `package.json` writes it, at the small role in `muted`. */
function expectTheLine(line: Element) {
  const { links, text } = readLine(line);
  expect(links).toEqual(['/privacy', '/terms']);
  expect(text).toBe(`${uk.privacy.link}·${uk.terms.link}·v${VERSION}`);
  const classes = line.className.split(/\s+/);
  expect(classes).toContain('text-small');
  expect(classes).toContain('text-muted');
}

/** Whether anything in `main` but the line's own nodes stands after it. */
function followers(line: Element) {
  return [...main().querySelectorAll('*')].filter(
    (el) =>
      !line.contains(el) &&
      (line.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
  );
}

describe('the signed-out shell', () => {
  describe.each([
    ['at md and up', true],
    ['below md', false],
  ])('%s', (_, desktop) => {
    it.each(['/sign-in', '/apply', '/privacy', '/terms'])(
      '%s carries the line, version included, under the card',
      async (path) => {
        breakpoint.desktop = desktop;
        await session.signOut();
        await open(path);
        const found = lines();
        expect(found).toHaveLength(1);
        expectTheLine(found[0]);
      },
    );

    it('/auth/callback carries it while it redeems', async () => {
      breakpoint.desktop = desktop;
      await session.signOut();
      await open('/auth/callback', { settle: false });
      await waitFor(() => expect(lines()).toHaveLength(1));
      expectTheLine(lines()[0]);
    });

    it('a refused caller’s answer carries it', async () => {
      breakpoint.desktop = desktop;
      showAnswer({ answer: 'pending', email: ME_EMAIL });
      await open('/settings');
      await waitFor(() => expect(lines()).toHaveLength(1));
      expectTheLine(lines()[0]);
    });

    it('the terms step carries it', async () => {
      breakpoint.desktop = desktop;
      api.termsAccepted = false;
      await open('/overview', { settle: false, client: queryClient as QueryClient });
      await waitFor(() => expect(document.body.textContent).toContain(uk.auth.terms.title));
      await waitFor(() => expect(lines()).toHaveLength(1));
      expectTheLine(lines()[0]);
    });

    it('the app failure carries it', () => {
      breakpoint.desktop = desktop;
      render(
        <MemoryRouter>
          <AppFailure />
        </MemoryRouter>,
      );
      expect(lines()).toHaveLength(1);
      expectTheLine(lines()[0]);
    });
  });
});

describe('the shell at md and up', () => {
  it.each(USER)('%s draws no line with the panel open', async (path) => {
    useSettings.setState({ sidebarCollapsed: false });
    await open(path);
    expect(lines(main())).toEqual([]);
  });

  it.each(USER)('%s draws the line at the screen’s end with the rail collapsed', async (path) => {
    collapse();
    await open(path);
    const found = await waitFor(() => {
      const l = lines(main());
      expect(l).toHaveLength(1);
      return l;
    });
    expectTheLine(found[0]);
    expect(followers(found[0])).toEqual([]);
  });

  it.each(ADMIN)('%s draws it at the end for the super-admin, collapsed', async (path) => {
    api.role = 'super_admin';
    collapse();
    await open(path);
    const found = await waitFor(() => {
      const l = lines(main());
      expect(l).toHaveLength(1);
      return l;
    });
    expectTheLine(found[0]);
    expect(followers(found[0])).toEqual([]);
  });

  // The ledger and the tables are capped to the window so the page does not scroll; `main` names the
  // line's room, its 16 above and its 16 line, while the screen draws it, and each cap counts it.
  it.each([
    ['collapsed', true, '32px'],
    ['open', false, '0px'],
  ])('names the line’s room for the capped boxes, the panel %s', async (_, rail, room) => {
    if (rail) collapse();
    await open('/transactions');
    expect(main().style.getPropertyValue('--legal-line')).toBe(room);
  });

  it.each([
    ['/transactions', '--ledger-top'],
    ['/balances', '--table-top'],
  ])('%s counts the line’s room in its cap', async (path, top) => {
    collapse();
    await open(path);
    const capped = [...main().querySelectorAll(`[class*="${top}"], [data-viewport*="${top}"]`)].map(
      (el) => `${el.className} ${el.getAttribute('data-viewport') ?? ''}`,
    );
    expect(capped.length).toBeGreaterThan(0);
    for (const cap of capped) expect(cap).toContain('-80px-var(--legal-line,0px)');
  });

  it('draws none while `/me` is out, and the line arrives with the screen', async () => {
    collapse();
    const release = hold('/me');
    await open('/balances', { settle: false });
    await act(async () => void (await new Promise((r) => setTimeout(r, 50))));
    expect(document.getElementById('app-sidebar'), 'no shell to draw in').not.toBeNull();
    expect(lines()).toEqual([]);
    await act(async () => release());
    await waitFor(() => expect(main().querySelector('h1')).not.toBeNull());
    await waitFor(() => expect(lines(main())).toHaveLength(1));
  });

  it('signed out, stands alone at the top of a screen behind the view', async () => {
    collapse();
    await openSignedOut('/balances');
    const found = await waitFor(() => {
      const l = lines(main());
      expect(l).toHaveLength(1);
      return l;
    });
    expect(document.getElementById('app-sidebar'), 'not the portfolio shell').not.toBeNull();
    expect(main().querySelector('h1')).toBeNull();
    const screen = main().querySelector('[data-screen]')!;
    expect(screen.textContent).toBe(found[0].textContent);
    // A block of its own as the screen's root, so it enters as one block, not as inline pieces.
    expect(screen.firstElementChild?.firstElementChild?.hasAttribute('data-legal-line')).toBe(true);
  });

  it.each(['/profile', '/admin/archive', '/admin/users'])(
    'signed out, %s draws nothing but the line, alone at its top',
    async (path) => {
      if (path.startsWith('/admin/')) api.role = 'super_admin';
      collapse();
      await openSignedOut(path);
      const found = await waitFor(() => {
        const l = lines(main());
        expect(l).toHaveLength(1);
        return l;
      });
      expect(document.getElementById('app-sidebar'), 'not the portfolio shell').not.toBeNull();
      const screen = main().querySelector('[data-screen]')!;
      expect(screen.textContent).toBe(found[0].textContent);
      expect(screen.firstElementChild?.firstElementChild?.hasAttribute('data-legal-line')).toBe(
        true,
      );
    },
  );

  // The line arrives with the content, never under a placeholder that holds the page's place.
  it('/profile draws none while its account is held, and the line with the page', async () => {
    collapse();
    const release = hold('/me/account');
    await open('/profile', { settle: false });
    await waitFor(() => expect(main().querySelector('[aria-busy="true"]')).not.toBeNull(), {
      timeout: 3_000,
    });
    expect(lines(main())).toEqual([]);
    await act(async () => release());
    await waitFor(() => expect(main().querySelector('[aria-busy="true"]')).toBeNull());
    await waitFor(() => expect(lines(main())).toHaveLength(1));
  });
});

// Every route of the shell, from the table, so a screen added later is held to the line too.
describe.each([
  ['collapsed', true],
  ['below md', false],
])('signed out under the shell, %s', (_, desktop) => {
  it.each(IN_SHELL)(
    '%s draws the line once, alone at its top or after its content',
    async (path) => {
      breakpoint.desktop = desktop;
      if (path.startsWith('/admin/')) api.role = 'super_admin';
      collapse();
      await openSignedOut(path);
      const found = await waitFor(() => {
        const l = lines(main());
        expect(l).toHaveLength(1);
        return l;
      });
      // The sidebar from md up, the dock below it: the portfolio shell, not /sign-in.
      const shell = desktop
        ? document.getElementById('app-sidebar')
        : document.querySelector('nav[aria-label="Навігація"]');
      expect(shell, 'not the portfolio shell').not.toBeNull();
      const screen = main().querySelector('[data-screen]')!;
      // /settings and the not-found screen draw signed out, and end on the line.
      if (path === '/settings' || path === '/nope') {
        expect(main().querySelector('h1')).not.toBeNull();
        expect(followers(found[0])).toEqual([]);
      } else {
        expect(screen.textContent).toBe(found[0].textContent);
      }
    },
  );
});

describe('the shell below md, «Ще» closed', () => {
  it.each(USER.filter((p) => p !== '/balances'))(
    '%s draws the line at the screen’s end',
    async (path) => {
      breakpoint.desktop = false;
      await open(path);
      const found = await waitFor(() => {
        const l = lines(main());
        expect(l).toHaveLength(1);
        return l;
      });
      expectTheLine(found[0]);
      expect(followers(found[0])).toEqual([]);
    },
  );

  it.each(ADMIN)('%s draws it at the end for the super-admin', async (path) => {
    breakpoint.desktop = false;
    api.role = 'super_admin';
    await open(path);
    const found = await waitFor(() => {
      const l = lines(main());
      expect(l).toHaveLength(1);
      return l;
    });
    expect(followers(found[0])).toEqual([]);
  });

  // M3: /balances loads rows as the window nears its end, so the line stands above them.
  it('/balances draws it between the chart and the rows', async () => {
    breakpoint.desktop = false;
    await open('/balances');
    const found = await waitFor(() => {
      const l = lines(main());
      expect(l).toHaveLength(1);
      return l;
    });
    expectTheLine(found[0]);
    expect(found[0].previousElementSibling?.querySelector('[role="status"]') ?? null).toBeNull();
    expect(found[0].nextElementSibling?.querySelector('[role="status"]')).not.toBeNull();
  });

  // Its placeholder holds the line's room, so the rows do not move when the view lands.
  it('/balances’ placeholder holds the line’s room between the chart and the rows', async () => {
    breakpoint.desktop = false;
    await open('/balances');
    const line = (await waitFor(() => lines(main())[0]))!;
    const card = line.previousElementSibling!;
    cleanup();
    render(
      <MemoryRouter>
        <BalancesPlaceholder />
      </MemoryRouter>,
    );
    const heldCard = [...document.querySelectorAll('[aria-busy="true"] *')].find(
      (el) => el.className === card.className,
    );
    expect(heldCard, 'the chart card differs from the screen’s').toBeDefined();
    const slot = heldCard!.nextElementSibling!;
    expect(slot.getAttribute('aria-hidden')).toBe('true');
    expect(slot.className.split(/\s+/)).toEqual(expect.arrayContaining(['h-4', 'mb-4']));
  });
});
