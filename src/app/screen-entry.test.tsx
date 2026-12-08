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
  diagnosis?: Promise<void>;
} = {};
vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = input instanceof Request ? input.url : String(input);
  const path = new URL(url, 'http://localhost').pathname;
  if (path.endsWith('/view')) await held.view;
  if (path.endsWith('/view/balances')) await held.page;
  if (path.endsWith('/view/day')) await held.day;
  if (path.endsWith('/view/series')) await held.series;
  if (path.endsWith('/admin/archive/diagnosis')) await held.diagnosis;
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
  held.diagnosis = undefined;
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

/** Each exit played (`route-exit.ts`): the copy it faded, its keyframes and timing. */
const exits = () =>
  animate.mock.calls.flatMap((args, i) => {
    const copy = animate.mock.contexts[i] as Element;
    return copy.hasAttribute('data-exit-copy')
      ? [{ copy, frames: args[0] as unknown, timing: args[1] as KeyframeAnimationOptions }]
      : [];
  });
const FADE_OUT = [{ opacity: 1 }, { opacity: 0 }];
const EXIT_TIMING = { duration: 90, easing: 'cubic-bezier(0.4, 0, 1, 1)' };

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

/** Past the screen's steps, so an arrival's own delay is the only one left. */
const pastTheEntry = () => act(() => new Promise((resolve) => setTimeout(resolve, 200)));
const atRest = { duration: 300, easing: EASE_SOFT, delay: 0, fill: 'backwards' };
/** A held read's content: one call, on its box, as the screen's blocks enter. */
const expectArrival = (box: Element | null | undefined) =>
  expect(calls().map(({ block, frames, timing }) => ({ block, frames, timing }))).toEqual([
    { block: box, frames: RISE, timing: atRest },
  ]);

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
    // A busy Save button is no placeholder box.
    expect(
      main().querySelector('[aria-busy="true"]:not(button)'),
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

// A drawn placeholder leaves as a step does (`motion.md` § Signed, A2): in place, over 90 ms, while
// its content enters. One never drawn, a refetch and reduced motion leave none.
describe('a placeholder that leaves', () => {
  /** The view held until the placeholder is drawn on `/overview`; the read is not yet let go. */
  async function openHeldOverview() {
    const view = hold();
    held.view = view.promise;
    await open('/overview', { settle: false });
    await waitFor(() => expect(main().querySelector('[aria-busy="true"]')).not.toBeNull(), {
      timeout: 3_000,
    });
    return view;
  }
  /** `/balances` with its page held: the table's box, laid out unseen until the delay has passed. */
  async function openHeldBalances() {
    const router = await open('/overview');
    const page = hold();
    held.page = page.promise;
    await act(() => router.navigate('/balances'));
    await waitFor(() => expect(title()).toBe(uk.screen.balances.title));
    return page;
  }
  // A busy button is no placeholder box.
  const drawn = () =>
    waitFor(
      () =>
        expect(
          main().querySelector('[aria-busy="true"]:not(.invisible):not(button)'),
        ).not.toBeNull(),
      { timeout: 3_000 },
    );

  it('fades the screen’s placeholder out in place as the content enters, once the view read answers', async () => {
    const view = await openHeldOverview();
    view.release();
    await waitFor(() => expect(title()).toBe(uk.screen.overview.title), { timeout: 3_000 });
    await settled();
    expect(exits(), 'one exit').toHaveLength(1);
    const [only] = exits();
    expect(only.frames).toEqual(FADE_OUT);
    expect(only.timing).toMatchObject(EXIT_TIMING);
    expect(only.copy.getAttribute('aria-busy')).toBe('true');
    expect(only.copy.querySelector('[data-placeholder]')).not.toBeNull();
    expect((only.copy as HTMLElement).style.position).toBe('fixed');
    // A copy with a transition duration slides from the corner it is appended in to its place.
    expect(only.copy.className).not.toMatch(/(^|\s)(duration|transition)/);
    expectEntry();
  });

  it('fades in on a box inside the one that leaves, so the copy fades from where the placeholder stood', async () => {
    const view = await openHeldOverview();
    view.release();
    await waitFor(() => expect(title()).toBe(uk.screen.overview.title), { timeout: 3_000 });
    await settled();
    const [only] = exits();
    // The exit's keyframes start at full opacity and decide the copy's own, so a fade-in still
    // running on its root is lost to them: the placeholder, half faded in, would flash to full.
    expect(only.copy.className).not.toMatch(/(^|\s)animate-in/);
    expect(only.copy.querySelector('.animate-in.fade-in [data-placeholder]')).not.toBeNull();
  });

  it('fades /balances’ table placeholder out as its page lands', async () => {
    const page = await openHeldBalances();
    await drawn();
    animate.mockClear();
    page.release();
    await settled();
    const table = () => blocks().find((b) => b.querySelector('table') && !b.closest('[aria-busy]'));
    await waitFor(() => expect(table()).toBeDefined());
    expect(exits(), 'one exit').toHaveLength(1);
    const [only] = exits();
    expect(only.copy.querySelector('table')).not.toBeNull();
    expect(only.copy.querySelector('[data-placeholder]')).not.toBeNull();
    expectArrival(table());
  });

  it('fades the quote rows’ placeholder out on / when another day’s read lands', async () => {
    const router = await open('/overview');
    const day = hold();
    held.day = day.promise;
    act(() => useDraft.getState().setDate('2026-07-20'));
    await act(() => router.navigate('/'));
    await waitFor(() => expect(title()).toBe(uk.screen.dailyQuotes.title));
    await drawn();
    animate.mockClear();
    day.release();
    await settled();
    expect(exits(), 'one exit').toHaveLength(1);
    const [only] = exits();
    expect(only.copy.querySelector('[data-placeholder]')).not.toBeNull();
    expect(calls(), 'the rows enter as one block').toHaveLength(1);
  });

  it('fades /yield’s curve placeholder out when its read lands', async () => {
    const router = await open('/overview');
    const series = hold();
    held.series = series.promise;
    await act(() => router.navigate('/yield'));
    await waitFor(() => expect(title()).toBe(uk.screen.yield.title));
    await waitFor(
      () =>
        expect(main().querySelector('[data-yield-card] [data-placeholder="chart"]')).not.toBeNull(),
      { timeout: 3_000 },
    );
    animate.mockClear();
    series.release();
    await settled();
    const card = main().querySelector('[data-yield-card]')!;
    await waitFor(() => expect(card.querySelector('[role="radiogroup"]')).not.toBeNull());
    expect(exits(), 'one exit').toHaveLength(1);
    const [only] = exits();
    expect(only.copy.querySelector('[data-placeholder="chart"]')).not.toBeNull();
    expectArrival(card.firstElementChild);
  });

  it('fades the archive’s figures and groups placeholders out once a read lands', async () => {
    api.role = 'super_admin';
    const diagnosis = hold();
    held.diagnosis = diagnosis.promise;
    await open('/admin/archive');
    await waitFor(() => expect(title()).toBe(uk.screen.archive.title));
    await pastTheEntry();
    animate.mockClear();
    fireEvent.click(screen.getByRole('button', { name: uk.archive.read.start }));
    await waitFor(() => expect(main().querySelector('[data-dash]')).not.toBeNull());
    diagnosis.release();
    await settled();
    await waitFor(() => expect(exits()).toHaveLength(2));
    // The groups' box leaves first (the next test).
    const copies = exits().map((e) => e.copy);
    expect(copies.filter((c) => c.querySelector('[data-dash]'))).toHaveLength(1);
    expect(copies.filter((c) => c.querySelector('[data-placeholder]'))).toHaveLength(1);
  });

  // The figures' box leaves the page's flow before the groups' is read; a box is placed where it
  // stood, so the one below must be read first.
  it('fades each archive placeholder out where it stood, though the one above it leaves too', async () => {
    api.role = 'super_admin';
    const diagnosis = hold();
    held.diagnosis = diagnosis.promise;
    await open('/admin/archive');
    await waitFor(() => expect(title()).toBe(uk.screen.archive.title));
    fireEvent.click(screen.getByRole('button', { name: uk.archive.read.start }));
    await waitFor(() => expect(main().querySelector('[data-dash]')).not.toBeNull());
    // jsdom lays nothing out: a box's top is 100 px for each sibling above it.
    const top = (el: Element) =>
      el.parentElement ? [...el.parentElement.children].indexOf(el) : 0;
    const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const y = this.hasAttribute('data-exit-copy') ? 0 : top(this) * 100;
      return { top: y, left: 0, width: 100, height: 100, bottom: y + 100, right: 100 } as DOMRect;
    });
    try {
      const stood = [...main().querySelectorAll('[aria-busy="true"]')]
        .filter((el) => el.parentElement?.classList.contains('flex-col'))
        .map((el) => `${top(el) * 100}px`);
      expect(stood, 'the figures’ box and the groups’').toHaveLength(2);
      diagnosis.release();
      await settled();
      await waitFor(() => expect(exits()).toHaveLength(2));
      const placed = exits().map((e) => (e.copy as HTMLElement).style.top);
      expect(placed.sort()).toEqual(stood.sort());
    } finally {
      rect.mockRestore();
    }
  });

  it('plays no exit when the view read answers before its placeholder is drawn', async () => {
    const view = hold();
    held.view = view.promise;
    await open('/overview', { settle: false });
    view.release();
    await waitFor(() => expect(title()).toBe(uk.screen.overview.title), { timeout: 3_000 });
    await settled();
    expect(exits()).toEqual([]);
  });

  it('plays no exit when an own read answers before its placeholder is drawn', async () => {
    const page = await openHeldBalances();
    expect(main().querySelector('[aria-busy="true"]')?.className, 'laid out unseen').toBe(
      'invisible',
    );
    animate.mockClear();
    page.release();
    await settled();
    expect(exits()).toEqual([]);
  });

  it('plays no exit on a refetch after a write', async () => {
    const router = await open('/');
    animate.mockClear();
    await act(() => client.invalidateQueries());
    await settled();
    expect(exits()).toEqual([]);
    await act(() => router.navigate('/balances'));
    await waitFor(() => expect(title()).toBe(uk.screen.balances.title));
    await settled();
    animate.mockClear();
    await act(() => client.invalidateQueries());
    await settled();
    expect(exits()).toEqual([]);
  });

  it('lets the placeholder go at once under reduced motion', async () => {
    media.reduced = true;
    const view = await openHeldOverview();
    view.release();
    await waitFor(() => expect(title()).toBe(uk.screen.overview.title), { timeout: 3_000 });
    await settled();
    expect(exits()).toEqual([]);
    expect(document.querySelector('[data-exit-copy]')).toBeNull();
    expect(main().querySelector('[data-placeholder]')).toBeNull();
  });

  // jsdom applies no stylesheet media query, so the appearing half is read off the class: an
  // animation the kill switch makes one frame, with no delay, which the kill switch leaves standing.
  it('draws the placeholder and lets it go without a fade under reduced motion', async () => {
    media.reduced = true;
    const view = await openHeldOverview();
    const fade = main().querySelector<HTMLElement>('[aria-busy="true"] > .animate-in.fade-in');
    expect(fade, 'no fade-in box in the drawn placeholder').not.toBeNull();
    expect(fade!.className).not.toMatch(/delay|transition/);
    expect(fade!.getAttribute('style')).toBeNull();
    const css = stripCss(
      readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'index.css'), 'utf8'),
      'index.css',
    );
    const kill = css.match(/@media \(prefers-reduced-motion: reduce\)\s*{([\s\S]*?)}\s*}/)?.[1];
    expect(kill).toMatch(/animation-duration:\s*0\.01ms !important;/);

    view.release();
    await waitFor(() => expect(title()).toBe(uk.screen.overview.title), { timeout: 3_000 });
    await settled();
    expect(exits()).toEqual([]);
    expect(main().querySelector('[data-placeholder]')).toBeNull();
  });
});
