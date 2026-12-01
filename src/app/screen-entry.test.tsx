// @vitest-environment jsdom
// A screen's entry (`motion.md` § Signed, E2 and A2): on a route change, and when content arrives
// after a load, the screen's top-level blocks rise 8 px and fade in once, in reading order, at
// 0 / 75 / 150 ms, further blocks on the third step. A refetch moves nothing, reduced motion swaps
// at once, and a press during it goes through.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildSeedBackup } from '@quirenote/core/seed';
import type { Asset, Transaction } from '@quirenote/core/types';
import { RouterProvider } from '../__fixtures__/router';
import { fakeApi, ME_EMAIL, ME_USER_ID, type FakeApi } from '../__fixtures__/fake-api';
import { stripCss } from '../__fixtures__/palette';
import { uk } from '../i18n/messages';

let api: FakeApi;
/** Reads held until the test lets them go: the view's own, and /balances' page. */
const held: {
  view?: Promise<void>;
  page?: Promise<void>;
  day?: Promise<void>;
  series?: Promise<void>;
} = {};
vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = input instanceof Request ? input.url : String(input);
  const path = new URL(url, 'http://localhost').pathname;
  if (path.endsWith('/view')) await held.view;
  if (path.endsWith('/view/balances')) await held.page;
  if (path.endsWith('/view/day')) await held.day;
  if (path.endsWith('/view/series')) await held.series;
  return api.fetch(input, init);
});
const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
vi.stubGlobal('__APP_VERSION__', '0.0.0');
vi.stubGlobal('scrollTo', () => {});
const media = { reduced: false, desktop: true };
vi.stubGlobal('matchMedia', (query: string) => ({
  get matches() {
    if (query.includes('prefers-reduced-motion')) return media.reduced;
    return query.includes('min-width') && media.desktop;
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
// jsdom has no Web Animations; the spy stands in for it and records each block it is called on.
const animate = vi.fn<(this: Element, ...args: Parameters<Element['animate']>) => Animation>(
  function () {
    // Stamped, so a test can read when each started.
    return {
      cancel() {},
      finished: Promise.resolve(),
      at: performance.now(),
    } as unknown as Animation;
  },
);
Object.defineProperty(Element.prototype, 'animate', {
  value: animate,
  configurable: true,
  writable: true,
});
afterAll(() => vi.unstubAllGlobals());

const { routes } = await import('../routes');
const { session, showAnswer } = await import('../auth/app');
const { useDraft } = await import('../state/draft');

const SEED = buildSeedBackup('2026-07-28T12:00:00');
/** The signed values, `ease-soft` read from the stylesheet below. */
const RISE = [
  { opacity: 0, transform: 'translateY(8px)' },
  { opacity: 1, transform: 'none' },
];
const EASE_SOFT = 'cubic-bezier(0.22, 1, 0.36, 1)';
const step = (i: number) => Math.min(i, 2) * 75;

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
afterEach(async () => {
  cleanup();
  // The unmount's exit plays a microtask later (`route-exit.ts`); counted here, not in the next test.
  await Promise.resolve();
  showAnswer(undefined);
  media.reduced = false;
  media.desktop = true;
  held.view = undefined;
  held.page = undefined;
  held.day = undefined;
  held.series = undefined;
  useDraft.getState().setDate('');
  animate.mockClear();
});

let client: QueryClient;
async function open(path: string, { settle = true, strict = false } = {}) {
  client = new QueryClient();
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const app = (
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
  render(strict ? <StrictMode>{app}</StrictMode> : app);
  if (settle) await settled();
  return router;
}
const settled = () =>
  waitFor(
    () => {
      expect(client.isFetching()).toBe(0);
      expect(document.querySelector('[aria-busy="true"]')).toBeNull();
    },
    { timeout: 3_000 },
  );
const hold = () => {
  let release = () => {};
  const promise = new Promise<void>((resolve) => (release = resolve));
  return { promise, release };
};

const main = () => document.querySelector('main')!;
/** The screen's root: the one element the route's screen draws, under the shell's wrapper. */
const root = () => main().firstElementChild!.firstElementChild!;
const blocks = () => [...root().children];
const title = () => document.querySelector('h1')?.textContent;
/** Each entry call as the block it moved, its keyframes, its timing and when it was made; the
 *  leaving screen's fade (`route-exit.ts`) is not the entry's. */
const calls = () =>
  animate.mock.calls
    .map((args, i) => ({
      block: animate.mock.contexts[i] as Element,
      frames: args[0] as unknown,
      timing: args[1] as KeyframeAnimationOptions,
      at: (animate.mock.results[i].value as unknown as { at: number }).at,
    }))
    .filter(({ block }) => !block.hasAttribute('data-exit-copy'));

/** The entry, once on each block of the screen, in reading order at the signed steps. */
function expectEntry() {
  const all = blocks();
  expect(all.length, 'a screen of at least three blocks').toBeGreaterThanOrEqual(3);
  const made = calls();
  expect(
    made.map((c) => c.block),
    'each block once, in reading order',
  ).toEqual(all);
  for (const [i, c] of made.entries()) {
    expect(c.frames).toEqual(RISE);
    expect(c.timing).toEqual({
      duration: 300,
      easing: EASE_SOFT,
      delay: step(i),
      fill: 'backwards',
    });
  }
}

/** No second fade inside the entry: the wrapper, the root, a block or a card carries none. */
function expectNoOwnFade() {
  const own = [
    main().firstElementChild!,
    root(),
    ...blocks(),
    ...main().querySelectorAll('.glass'),
  ];
  expect(own.filter((el) => el.classList.contains('animate-in')).map((el) => el.className)).toEqual(
    [],
  );
}

it('takes ease-soft as the stylesheet defines it', () => {
  const css = stripCss(
    readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'index.css'), 'utf8'),
    'index.css',
  );
  expect(css).toMatch(/--ease-soft: cubic-bezier\(0\.22, 1, 0\.36, 1\);/);
});

describe('on a route change', () => {
  it('raises the new screen’s blocks once, in reading order, at the signed steps', async () => {
    const router = await open('/balances');
    animate.mockClear();
    await act(() => router.navigate('/overview'));
    await waitFor(() => expect(title()).toBe(uk.screen.overview.title));
    await settled();
    expectEntry();
    expectNoOwnFade();
  });

  it('counts content whose own read is already in as part of the entry, not an arrival', async () => {
    const router = await open('/balances');
    await act(() => router.navigate('/overview'));
    await waitFor(() => expect(title()).toBe(uk.screen.overview.title));
    animate.mockClear();
    await act(() => router.navigate('/balances'));
    await waitFor(() => expect(title()).toBe(uk.screen.balances.title));
    await settled();
    expectEntry();
  });

  // The app mounts under StrictMode, whose second effect run is not a second entry.
  it('raises them once under StrictMode too', async () => {
    const router = await open('/balances', { strict: true });
    animate.mockClear();
    await act(() => router.navigate('/overview'));
    await waitFor(() => expect(title()).toBe(uk.screen.overview.title));
    await settled();
    expectEntry();
  });

  it('is an instant swap under reduced motion', async () => {
    media.reduced = true;
    const router = await open('/balances');
    animate.mockClear();
    await act(() => router.navigate('/overview'));
    await waitFor(() => expect(title()).toBe(uk.screen.overview.title));
    await settled();
    expect(animate).not.toHaveBeenCalled();
    expect(blocks().length).toBeGreaterThanOrEqual(3);
    expectNoOwnFade();
  });

  it('never blocks a press: a link pressed while the blocks still rise goes through at once', async () => {
    const router = await open('/balances');
    await act(() => router.navigate('/overview'));
    await waitFor(() => expect(title()).toBe(uk.screen.overview.title));
    for (const block of blocks()) {
      expect(block.hasAttribute('inert')).toBe(false);
      expect((block as HTMLElement).style.pointerEvents).not.toBe('none');
    }
    fireEvent.click(screen.getByRole('link', { name: uk.analytics.overview.openAllocation }));
    await waitFor(() => expect(title()).toBe(uk.screen.allocation.title));
  });
});

describe('after a load', () => {
  it('raises the content as a route change does once a held view read answers, and not the placeholder', async () => {
    const view = hold();
    held.view = view.promise;
    await open('/overview', { settle: false });
    await waitFor(() => expect(main().querySelector('[aria-busy="true"]')).not.toBeNull(), {
      timeout: 3_000,
    });
    expect(animate, 'the placeholder is not the entry’s').not.toHaveBeenCalled();
    view.release();
    await waitFor(() => expect(title()).toBe(uk.screen.overview.title), { timeout: 3_000 });
    await settled();
    // No wrapper of `Loadable`'s between the shell's and the screen's root.
    expect(root().querySelector('h1')).not.toBeNull();
    expectEntry();
    expectNoOwnFade();
  });

  /** Past the screen's steps, so an arrival's own delay is the only one left. */
  const pastTheEntry = () => act(() => new Promise((resolve) => setTimeout(resolve, 200)));
  const atRest = { duration: 300, easing: EASE_SOFT, delay: 0, fill: 'backwards' };
  /** A held read's content: one call, on its box, as the screen's blocks enter. */
  const expectArrival = (box: Element | null | undefined) =>
    expect(calls().map(({ block, frames, timing }) => ({ block, frames, timing }))).toEqual([
      { block: box, frames: RISE, timing: atRest },
    ]);

  it('raises /balances’ table as one block when its own page read lands', async () => {
    const router = await open('/overview');
    const page = hold();
    held.page = page.promise;
    await act(() => router.navigate('/balances'));
    await waitFor(() => expect(title()).toBe(uk.screen.balances.title));
    await pastTheEntry();
    animate.mockClear();
    page.release();
    await settled();
    // The placeholder draws a table of its own, inside its busy box.
    const table = () => blocks().find((b) => b.querySelector('table') && !b.closest('[aria-busy]'));
    await waitFor(() => expect(table()).toBeDefined());
    expectArrival(table());
  });

  it('raises /balances’ records as one block below md, where their box is kept', async () => {
    media.desktop = false;
    const router = await open('/overview');
    const page = hold();
    held.page = page.promise;
    await act(() => router.navigate('/balances'));
    await waitFor(() => expect(title()).toBe(uk.screen.balances.title));
    await pastTheEntry();
    animate.mockClear();
    page.release();
    await settled();
    const records = () => blocks().find((b) => b.querySelector('dl'));
    await waitFor(() => expect(records()).toBeDefined());
    expectArrival(records());
  });

  it('keeps an arrival during the entry behind the blocks above it', async () => {
    const router = await open('/overview');
    const page = hold();
    held.page = page.promise;
    animate.mockClear();
    await act(() => router.navigate('/balances'));
    page.release();
    await settled();
    const table = () => blocks().find((b) => b.querySelector('table') && !b.closest('[aria-busy]'));
    await waitFor(() => expect(table()).toBeDefined());
    const made = calls();
    const arrival = made.at(-1)!;
    expect(arrival.block).toBe(table());
    // It starts no sooner than the screen's third step, whenever the read lands; the entry is
    // stamped a hair before its first call, hence the millisecond.
    expect(arrival.at + Number(arrival.timing.delay)).toBeGreaterThanOrEqual(made[0].at + 150 - 1);
  });

  it('raises the quote rows on / as one block when another day’s read lands', async () => {
    const router = await open('/overview');
    const day = hold();
    held.day = day.promise;
    // A day other than the view's own is a read of its own.
    act(() => useDraft.getState().setDate('2026-07-20'));
    await act(() => router.navigate('/'));
    await waitFor(() => expect(title()).toBe(uk.screen.dailyQuotes.title));
    expect(
      main().querySelector('[aria-busy="true"]'),
      'the rows wait on the day read',
    ).not.toBeNull();
    await pastTheEntry();
    animate.mockClear();
    day.release();
    await settled();
    const quotes = [...main().querySelectorAll('input')];
    expect(quotes.length).toBeGreaterThan(0);
    // One box holds every row, and it is not a block of the screen's own.
    const box = calls()[0]?.block;
    expect(quotes.every((q) => box?.contains(q))).toBe(true);
    expect(blocks()).not.toContain(box);
    expectArrival(box);
  });

  it('raises /yield’s curve when its own read lands', async () => {
    const router = await open('/overview');
    const series = hold();
    held.series = series.promise;
    await act(() => router.navigate('/yield'));
    await waitFor(() => expect(title()).toBe(uk.screen.yield.title));
    await pastTheEntry();
    animate.mockClear();
    series.release();
    await settled();
    const card = main().querySelector('[data-yield-card]')!;
    // The chart's own segmented control is drawn once the curve is.
    await waitFor(() => expect(card.querySelector('[role="radiogroup"]')).not.toBeNull());
    expectArrival(card.firstElementChild);
  });

  // Its repairs and run log stand between them, already drawn, and stay put.
  it('raises the archive’s figures and the groups below the log, in order, once a read lands', async () => {
    api.role = 'super_admin';
    await open('/admin/archive');
    await waitFor(() => expect(title()).toBe(uk.screen.archive.title));
    await pastTheEntry();
    const rootBefore = root();
    animate.mockClear();
    fireEvent.click(screen.getByRole('button', { name: uk.archive.read.start }));
    await settled();
    await waitFor(() => expect(calls()).toHaveLength(2));
    const [figures, groups] = calls();
    expect(root(), 'the screen is not entered again').toBe(rootBefore);
    expect(blocks()).not.toContain(figures.block);
    expect(figures.block.nextElementSibling, 'the repairs follow the figures').not.toBeNull();
    expect(figures.block.compareDocumentPosition(groups.block)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect([figures.timing.delay, groups.timing.delay]).toEqual([0, 75]);
    expect(figures.frames).toEqual(RISE);
  });

  it('moves no block on a refetch after a write', async () => {
    await open('/');
    const before = blocks();
    animate.mockClear();
    await act(() => client.invalidateQueries());
    await settled();
    expect(animate).not.toHaveBeenCalled();
    const after = blocks();
    expect(after.length).toBe(before.length);
    expect(
      after.every((b, i) => b === before[i]),
      'the same nodes, none remounted',
    ).toBe(true);
  });
});
