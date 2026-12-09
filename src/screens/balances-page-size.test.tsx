// @vitest-environment jsdom
// The Balances table scrolls on instead of paging: the next page is read as the reader nears the end
// of what is shown, and lands under the rows already there (#743). The size is core's one, the same
// the server's page is cut by (#189), mocked here to a size no hard-coded page has. Each page is a
// read of its own.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { makeFormat } from '@quirenote/core/money';
import { buildSeedSnapshots, SEED_ASSETS, SEED_TRANSACTIONS } from '@quirenote/core/seed';
import type { Snapshot } from '@quirenote/core/types';
import { balancesOf, viewDataOf } from '../__fixtures__/stored-view';
import { uk } from '../i18n/messages';

// The legal line prints the version the build inlines.
vi.stubGlobal('__APP_VERSION__', '0.0.0');

const SNAPSHOTS = buildSeedSnapshots();
let snapshots: Snapshot[] = SNAPSHOTS;
// A page held back until the test lets it through.
let gate: Promise<void> | undefined;
let desktop = true;
const TODAY = '2026-07-28';

vi.mock('@quirenote/core/view/balances-page', () => ({ BALANCES_PAGE_SIZE: 4 }));
// The API's client, whose pages are held back until the test lets them through.
vi.mock('../lib/api', () => ({
  repo: {
    readMe: vi.fn(async () => ({ userId: 'u', email: 'u@example.com', role: 'user' })),
    readView: vi.fn(),
    readBalances: vi.fn(),
  },
}));
// The chart is not what is measured, and jsdom lays nothing out for it.
vi.mock('../components/charts/BalancesArea', () => ({ BalancesArea: () => null }));
vi.mock('../hooks/useIsDesktop', () => ({ useIsDesktop: () => desktop }));
// The box the table scrolls in, marked as Radix marks it, so the observer's root can be told.
vi.mock('../components/ui/Scroller', () => ({
  Scroller: ({ children }: { children: ReactNode }) => (
    <div data-radix-scroll-area-viewport="">{children}</div>
  ),
}));

/** One observer the screen made: what it was made with, and whether it still watches. */
interface Watching {
  callback: IntersectionObserverCallback;
  options: IntersectionObserverInit | undefined;
  watched: Element[];
  live: boolean;
}
// jsdom has no `IntersectionObserver`, and the screen feature-detects it; these are driven by hand,
// unless `inViewAtOnce` makes them report as a browser's does: an entry on `observe()`.
const watchers: Watching[] = [];
let inViewAtOnce = false;
class Watcher {
  private readonly mine: Watching;
  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.mine = { callback, options, watched: [], live: true };
    watchers.push(this.mine);
  }
  observe(el: Element) {
    this.mine.watched.push(el);
    if (!inViewAtOnce) return;
    setTimeout(() => {
      if (this.mine.live) {
        this.mine.callback(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          this as unknown as IntersectionObserver,
        );
      }
    }, 0);
  }
  unobserve() {}
  disconnect() {
    this.mine.live = false;
  }
}

beforeAll(() => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
  });
  // The table's box measures its top on resize; jsdom has no observer to do it with.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
const { Balances } = await import('./Balances');
const { repo } = await import('../lib/api');

const tables = () => ({ assets: SEED_ASSETS, snapshots, transactions: SEED_TRANSACTIONS });
/** The pages asked for, in order. */
const pagesAsked = () => vi.mocked(repo.readBalances).mock.calls.map(([page]) => page);

beforeEach(() => {
  watchers.length = 0;
  Object.defineProperty(globalThis, 'IntersectionObserver', { value: Watcher, configurable: true });
  vi.mocked(repo.readView).mockReset();
  vi.mocked(repo.readView).mockImplementation(async () => viewDataOf(tables(), TODAY));
  vi.mocked(repo.readBalances).mockReset();
  vi.mocked(repo.readBalances).mockImplementation(async (page: number) => {
    await gate;
    return balancesOf(tables(), page, TODAY);
  });
});
afterEach(() => {
  cleanup();
  snapshots = SNAPSHOTS;
  gate = undefined;
  desktop = true;
  inViewAtOnce = false;
  delete (globalThis as Partial<typeof globalThis>).IntersectionObserver;
});

const live = () => watchers.filter((w) => w.live);
/** The reader nears the end: the newest observer still watching reports it in view `times` over,
 *  all before the screen has drawn what the first one started. */
async function near(times = 1) {
  await waitFor(() => expect(live()).not.toHaveLength(0));
  const watching = live().at(-1)!;
  act(() => {
    for (let i = 0; i < times; i++) {
      watching.callback(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        watching as unknown as IntersectionObserver,
      );
    }
  });
}
/** Holds the next pages back, and returns what lets them through. */
function hold() {
  let release!: () => void;
  gate = new Promise<void>((r) => (release = r));
  return () => act(async () => release());
}

/** The shown rows: the table's, or the records, whichever shell is mounted. */
const shown = (container: HTMLElement) =>
  container.querySelectorAll(desktop ? 'tbody tr:not([data-placeholder-more])' : 'dl');
const firstDates = (container: HTMLElement) =>
  [...container.querySelectorAll('tbody tr:not([data-placeholder-more])')].map(
    (tr) => tr.querySelector('td')?.textContent,
  );
const since = () => makeFormat('uk').date(viewDataOf(tables(), TODAY).view.balances.earliest!);
/** The count line for `rows` shown. */
const showing = (rows: number) =>
  uk.analytics.prose.showingSnapshots(rows, balancesOf(tables(), 0, TODAY).total, since());

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // A router, for the links of the legal line the screen draws below md.
  const view = render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <Balances />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return { client, ...view };
}

describe('the Balances table', () => {
  it('shows a page of the size core names', async () => {
    const { container } = mount();
    await waitFor(() => expect(shown(container)).toHaveLength(4));
  });

  // AC4: the page overfills the box (`balances-page-rule.test.ts`), so the end is out of view when
  // the rows draw, and the reader's scroll is what asks for the second.
  it('asks for one page on arrival, and no second until the reader nears the end', async () => {
    const { container } = mount();
    await waitFor(() => expect(shown(container)).toHaveLength(4));
    await waitFor(() => expect(live()).toHaveLength(1));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(pagesAsked()).toEqual([0]);
  });

  it('loads the next page under three placeholder rows as the end of the box nears, the rows shown staying put', async () => {
    const { container } = mount();
    await waitFor(() => expect(shown(container)).toHaveLength(4));
    const first = firstDates(container);

    // The box the rows scroll in is the observer's root, with room for the three rows to come.
    await waitFor(() => expect(live()).toHaveLength(1));
    const { options } = live()[0];
    expect(options?.root).toBe(container.querySelector('[data-radix-scroll-area-viewport]'));
    expect(options?.rootMargin).toBe('0px 0px 108px 0px');

    const release = hold();
    await near();
    await waitFor(() => expect(pagesAsked()).toContain(1));
    await waitFor(() =>
      expect(container.querySelectorAll('tbody tr[data-placeholder-more]')).toHaveLength(3),
    );
    for (const row of container.querySelectorAll('tbody tr[data-placeholder-more] td')) {
      expect(row.classList.contains('h-9')).toBe(true);
    }
    expect(firstDates(container).slice(0, 4)).toEqual(first);

    await release();
    await waitFor(() => expect(shown(container)).toHaveLength(8));
    expect(firstDates(container).slice(0, 4)).toEqual(first);
    expect(container.querySelectorAll('[data-placeholder-more]')).toHaveLength(0);
  });

  it('below md the records scroll on the same way, with one placeholder record', async () => {
    desktop = false;
    const { container } = mount();
    await waitFor(() => expect(shown(container)).toHaveLength(4));

    // The page scrolls here, so the window is the root.
    await waitFor(() => expect(live()).toHaveLength(1));
    expect(live()[0].options?.root).toBeNull();

    const release = hold();
    await near();
    await waitFor(() => expect(pagesAsked()).toContain(1));
    await waitFor(() =>
      expect(container.querySelectorAll('[data-placeholder-record]')).toHaveLength(1),
    );
    const card = container.querySelector('dl')!.parentElement!.parentElement!;
    expect(card.lastElementChild).toBe(container.querySelector('[data-placeholder-record]'));

    await release();
    await waitFor(() => expect(shown(container)).toHaveLength(8));
    expect(container.querySelectorAll('[data-placeholder-record]')).toHaveLength(0);
  });

  it('has no «Назад» or «Далі», and the count line counts what is shown', async () => {
    const { container } = mount();
    await waitFor(() => expect(shown(container)).toHaveLength(4));
    expect(container.querySelector('button')).toBeNull();
    expect(container.textContent).not.toContain('Назад');
    expect(container.textContent).not.toContain('Далі');
    expect(container.textContent).toContain(showing(4));

    await near();
    await waitFor(() => expect(shown(container)).toHaveLength(8));
    expect(container.textContent).toContain(showing(8));
  });

  // AC5: the count is the polite summary a reader hears for a page that lands, never row by row,
  // and the box is busy for as long as the page is out.
  it.each([
    ['the table', true],
    ['the records', false],
  ])(
    'is aria-busy while a page is out, and says the new count in a polite live region: %s',
    async (_, isDesktop) => {
      desktop = isDesktop;
      const { container } = mount();
      await waitFor(() => expect(shown(container)).toHaveLength(4));
      const busy = isDesktop
        ? container.querySelector('table')!
        : container.querySelector('dl')!.parentElement!.parentElement!.parentElement!;
      const status = container.querySelector('[role="status"]')!;
      expect(status.textContent).toBe(showing(4));
      expect(busy.getAttribute('aria-busy')).toBeNull();

      const release = hold();
      await near();
      await waitFor(() => expect(busy.getAttribute('aria-busy')).toBe('true'));

      await release();
      await waitFor(() => expect(shown(container)).toHaveLength(8));
      expect(busy.getAttribute('aria-busy')).toBeNull();
      // The same node, since a region inserted with its text is not announced.
      expect(container.querySelector('[role="status"]')).toBe(status);
      expect(status.textContent).toBe(showing(8));
    },
  );

  // The end can be reported twice before the screen has drawn what the first started, and the page
  // after the last is never asked for: it lands empty.
  it('asks once for two nears while a page is out, and nothing past the last page', async () => {
    snapshots = SNAPSHOTS.slice(-10);
    const { container } = mount();
    await waitFor(() => expect(shown(container)).toHaveLength(4));

    const release = hold();
    await near(2);
    await waitFor(() => expect(pagesAsked()).toContain(1));
    await release();
    await waitFor(() => expect(shown(container)).toHaveLength(8));
    expect(pagesAsked().filter((page) => page === 1)).toHaveLength(1);

    await near();
    // The last page, two rows, and no read past it.
    await waitFor(() => expect(shown(container)).toHaveLength(10));
    await waitFor(() => expect(live()).toHaveLength(0));
    expect(pagesAsked()).not.toContain(3);
  });

  // A page that fails leaves the end in view, and a browser's fresh observer reports it at once: the
  // read is not made again by that, for the retry is not the screen's to loop.
  it('asks once for a next page that fails, though the end stays in view', async () => {
    inViewAtOnce = true;
    vi.mocked(repo.readBalances).mockImplementation(async (page: number) => {
      if (page === 0) return balancesOf(tables(), page, TODAY);
      await new Promise((r) => setTimeout(r, 20));
      throw new Error('503');
    });
    const { container } = mount();
    await waitFor(() => expect(pagesAsked()).toContain(1));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 200));
    });
    expect(pagesAsked().filter((page) => page === 1)).toHaveLength(1);
    expect(shown(container)).toHaveLength(4);
    expect(container.querySelectorAll('[data-placeholder-more]')).toHaveLength(0);
    expect(container.querySelector('table')!.getAttribute('aria-busy')).toBeNull();
  });

  // A replace or a clear made elsewhere reaches this screen when the view is read again: the rows
  // are read from the first page, and the pages the new rows do not reach are not.
  it('reads from the first page again when the rows shrink under the ones shown', async () => {
    const { container, client } = mount();
    await waitFor(() => expect(shown(container)).toHaveLength(4));
    for (const rows of [8, 12]) {
      await near();
      await waitFor(() => expect(shown(container)).toHaveLength(rows));
    }

    snapshots = SNAPSHOTS.slice(-6);
    await act(async () => {
      await client.invalidateQueries();
    });
    const pages = [0, 1].map((page) => balancesOf(tables(), page, TODAY));
    await waitFor(() =>
      expect(firstDates(container)).toEqual(
        pages.flatMap((p) => p.rows.map((r) => makeFormat('uk').date(r.date))),
      ),
    );
    expect(pages[1].next).toBeNull();
  });
});
