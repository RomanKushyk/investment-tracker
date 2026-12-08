// @vitest-environment jsdom
// Every route, rendered cold through the real router, shell, client and transport over a fake of the
// user API, counting the requests the API sees: the account's `GET /me` and then the view are read
// once each, the settings and the role riding `/me`, and a screen or a form reads no more than that
// beyond the wide figures it names (*Cloud target*).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { inputValue, makeFormat } from '@quirenote/core/money';
import { buildSeedBackup } from '@quirenote/core/seed';
import type { Asset, Transaction } from '@quirenote/core/types';
import { viewBody } from '@quirenote/core/view/serve';
import { RouterProvider } from '../__fixtures__/router';
import { fakeApi, type FakeApi } from '../__fixtures__/fake-api';
import { NAV_TRIGGER_ID, SIDEBAR_COLLAPSE_ID } from '../app/nav-ids';
import { uk } from '../i18n/messages';

const SEED = buildSeedBackup('2026-07-28T12:00:00');
const TODAY = '2026-07-28';
const rowsOfSeed = () => ({
  assets: SEED.assets as Asset[],
  transactions: SEED.transactions as Transaction[],
  prices: SEED.prices,
});
const served = () => ({
  assets: SEED.assets as Asset[],
  transactions: SEED.transactions as Transaction[],
  userPrices: SEED.prices,
  archiveRows: [],
  paymentDates: [],
  today: TODAY,
  fx: undefined,
});

// The API a page is served by: a new one for each test, behind the one `fetch` the page was given.
// `hold`, when a test sets it, keeps each data route's answer until it settles.
let api: FakeApi;
let hold: ((path: string) => Promise<void>) | undefined;
vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(input instanceof Request ? input.url : String(input), 'http://localhost');
  const path = url.pathname.replace(/^\/relay/, '');
  const answer = await api.fetch(input, init);
  if (hold !== undefined && path !== '/' && !path.startsWith('/auth/')) await hold(path);
  return answer;
});
// jsdom lays nothing out for a chart, so the curve is told by the date it ends on.
vi.mock('../components/charts/YieldLines', () => ({
  YieldLines: ({ data }: { data: { date: string }[] }) => (
    <div data-testid="curve" data-ends={data.at(-1)?.date} />
  ),
}));
// «Окремо», the view /yield opens on.
vi.mock('../components/charts/YieldPanels', () => ({
  YieldPanels: ({ data }: { data: { date: string }[] }) => (
    <div data-testid="curve" data-ends={data.at(-1)?.date} />
  ),
}));

// Set before the route graph loads: the persisted stores read `localStorage` as they load.
const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
vi.stubGlobal('__APP_VERSION__', '0.0.0');
// jsdom lays nothing out and answers no media query: the breakpoint is the one a test moves.
const breakpoint = { desktop: true, listeners: new Set<() => void>() };
vi.stubGlobal('matchMedia', (query: string) => ({
  get matches() {
    return query.includes('min-width') && breakpoint.desktop;
  },
  media: query,
  addEventListener: (_: string, listener: () => void) => {
    if (query.includes('min-width')) breakpoint.listeners.add(listener);
  },
  removeEventListener: (_: string, listener: () => void) => breakpoint.listeners.delete(listener),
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

// Loaded while the file is collected, as routes.test.ts loads it, so the import counts against no
// test's timeout.
const { routes } = await import('../routes');
const { useDraft } = await import('../state/draft');
const { useSettings } = await import('../state/settings');
const { VIEW_STALE_MS } = await import('../hooks/queries');
const { PLACEHOLDER_AFTER_MS } = await import('../hooks/loading');
const { meKey } = await import('../lib/me-key');

beforeEach(() => {
  api = fakeApi(rowsOfSeed(), { today: TODAY });
});
afterEach(() => {
  cleanup();
  hold = undefined;
  vi.useRealTimers();
  // A test that opens the quotes form on a past day leaves the draft on that day.
  useDraft.setState(useDraft.getInitialState(), true);
  useSettings.setState(useSettings.getInitialState(), true);
  breakpoint.desktop = true;
});

async function open(path: string) {
  const client = new QueryClient();
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const view = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await settle(client, path);
  return { client, view, router };
}

/** Every read the page makes, answered and drawn: a wide figure's read starts once the screen is,
 *  and the curve's marks nothing busy, so it is looked for. Two held reads in a row are slow. */
async function settle(client: QueryClient, path?: string) {
  await waitFor(
    () => {
      expect(document.querySelector('main h1')).not.toBeNull();
      expect(document.querySelector('main [aria-busy="true"]')).toBeNull();
      if (path === '/yield') screen.getByTestId('curve');
      expect(client.isFetching()).toBe(0);
    },
    { timeout: 3_000 },
  );
}

/** What the API was asked, by route: the data routes only, the relay's refresh being the session's. */
const asked = () => {
  const count = (route: string) => api.seen.filter((r) => r.path.split('?')[0] === route).length;
  return {
    view: count('/view'),
    series: count('/view/series'),
    balances: count('/view/balances'),
    day: count('/view/day'),
    me: count('/me'),
    total: api.seen.length,
  };
};

// The wide figures are reads of their own: the curve by period, the table by page. Settings reads
// nothing beyond the `/me` the shell has read.
const READS: [string, { series: number; balances: number }][] = [
  ['/', { series: 0, balances: 0 }],
  ['/transactions', { series: 0, balances: 0 }],
  ['/overview', { series: 0, balances: 0 }],
  ['/balances', { series: 0, balances: 1 }],
  ['/payouts', { series: 0, balances: 0 }],
  ['/yield', { series: 1, balances: 0 }],
  ['/attributes', { series: 1, balances: 0 }],
  ['/seasonality', { series: 0, balances: 0 }],
  ['/portfolio', { series: 0, balances: 0 }],
  ['/allocation', { series: 0, balances: 0 }],
  ['/settings', { series: 0, balances: 0 }],
];

describe('a cold render', () => {
  it.each(READS)('%s sends the view and /me, and the wide figure it names', async (path, wide) => {
    await open(path);
    // Today's quotes ride the view, so no route asks for a day, and none of them writes.
    expect(asked()).toEqual({
      view: 1,
      series: wide.series,
      balances: wide.balances,
      day: 0,
      me: 1,
      total: 2 + wide.series + wide.balances,
    });
  });

  // One after the other: the view is asked for only once `/me` has named a user, so a role still
  // unknown reads no portfolio (*Not found and failures*).
  it('asks for the view only once /me has answered', async () => {
    let release!: () => void;
    const answered = new Promise<void>((resolve) => (release = resolve));
    hold = async (path) => {
      if (path === '/me') await answered;
    };
    const opened = open('/overview');
    await waitFor(() => expect(asked().me).toBe(1));
    await act(async () => void (await new Promise((r) => setTimeout(r, 50))));
    expect(asked()).toMatchObject({ view: 0, me: 1, total: 1 });
    release();
    await opened;
    expect(api.seen.map((r) => r.path.split('?')[0])).toEqual(['/me', '/view']);
  });

  it('shows the figures of the view it read', async () => {
    await open('/payouts');
    const { income } = viewBody(served()).view.payouts;
    expect(document.body.textContent).toContain(makeFormat('uk').money(income.total));
  });
});

describe('moving between screens', () => {
  it('sends nothing more, and a screen’s own wide figure when it is opened', async () => {
    const { client, router } = await open('/overview');
    expect(asked().total).toBe(2);
    // «Атрибути» reads the curve /yield has, at the same period: the cache answers it.
    for (const path of ['/payouts', '/yield', '/attributes', '/balances', '/portfolio', '/']) {
      await act(async () => {
        await router.navigate(path);
      });
      await settle(client, path);
    }
    expect(asked()).toEqual({ view: 1, series: 1, balances: 1, day: 0, me: 1, total: 4 });
  });

  it('sends nothing for any screen that has no wide figure of its own', async () => {
    const { client, router } = await open('/overview');
    for (const path of [
      '/transactions',
      '/payouts',
      '/seasonality',
      '/portfolio',
      '/allocation',
      '/settings',
      '/',
    ]) {
      await act(async () => {
        await router.navigate(path);
      });
      await settle(client, path);
    }
    // Settings reads the account's role off the load's `/me`, and asks nothing of its own.
    expect(asked()).toMatchObject({ view: 1, me: 1, total: 2 });
  });

  // The shell remounts the screen on a route change; the placeholders' clock is the read's.
  it('shows the placeholders when the view has been out for their delay, whatever screen the move mounted', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    hold = (path) => (path === '/view' ? new Promise<void>(() => {}) : Promise.resolve());
    const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
    const busy = () => document.querySelector('main [aria-busy="true"]');
    const router = createMemoryRouter(routes, { initialEntries: ['/overview'] });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await tick(0);
    expect(asked().view).toBe(1);

    await tick(200);
    await act(async () => void (await router.navigate('/payouts')));
    await tick(PLACEHOLDER_AFTER_MS - 200 - 1);
    expect(busy()).toBeNull();
    await tick(1);
    expect(busy()).not.toBeNull();
  });

  // The view is not asked for until `/me` names a user, so `/me`'s wait is not the view's.
  it('counts nothing while /me is out: a view that answers soon after shows no placeholder', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const after = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
    hold = (path) =>
      path === '/me' ? after(950) : path === '/view' ? after(100) : Promise.resolve();
    const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
    const busy = () => document.querySelector('main [aria-busy="true"]');
    const router = createMemoryRouter(routes, { initialEntries: ['/overview'] });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    let seen = false;
    for (let t = 0; t < 1600; t += 10) {
      await tick(10);
      seen ||= busy() !== null;
    }
    expect(asked().view).toBe(1);
    expect(seen).toBe(false);
  });
});

describe('a form', () => {
  it('the asset dialogs send nothing: opening the form and the delete dialog', async () => {
    await open('/portfolio');
    fireEvent.click(screen.getByRole('button', { name: uk.edit.edit }));
    fireEvent.click(await screen.findByRole('button', { name: uk.assets.add }));
    await screen.findByRole('dialog');
    expect(asked().total).toBe(2);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const reit = SEED.assets[0];
    const counts = viewBodyCounts(reit.id);
    fireEvent.click(await screen.findByRole('button', { name: uk.assets.deleteAria(reit.name) }));
    const dialog = await screen.findByRole('alertdialog');
    // The delete dialog names what the delete takes, as the view counted it.
    expect(dialog.textContent).toContain(
      uk.assets.deleteBody(counts.transactions, counts.quoteDays),
    );
    expect(asked().total).toBe(2);
  });

  it('the quotes form reads one day when it is opened on a past date', async () => {
    const past = '2026-07-20';
    useDraft.setState({ date: past, quotes: {}, origins: {} });
    await open('/');
    expect(asked()).toMatchObject({ view: 1, me: 1, day: 1, total: 3 });
    expect(api.seen.at(-1)?.path).toBe(`/view/day?date=${past}`);
    // The form is filled with what was recorded that day, not with today's.
    await waitFor(() => expect(Object.keys(useDraft.getState().quotes).length).toBeGreaterThan(0));
    for (const [id, quote] of Object.entries(recordedOn(past))) {
      expect(useDraft.getState().quotes[id]).toBe(inputValue(quote, 2));
    }
  });
});

function viewBodyCounts(id: string) {
  return viewBody(served()).deleteCounts[id];
}
function recordedOn(date: string) {
  const day = api.seen.find((r) => r.path === `/view/day?date=${date}`);
  expect(day).toBeDefined();
  return viewBody({ ...served(), today: date }).today.quotes;
}

describe('a page shown again', () => {
  const showAgain = async (client: QueryClient) => {
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    });
    await settle(client);
  };

  it('sends nothing while what it holds is fresh', async () => {
    const { client } = await open('/yield');
    const before = asked().total;

    await showAgain(client);

    expect(asked().total).toBe(before);
  });

  it('revalidates what is on show once it has gone stale, with the tag it holds, and gets 304s', async () => {
    // A fixed midday start, so the stale step below never crosses a day: a new day asks more.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T12:00:00`) });
    const { client } = await open('/yield');
    expect(api.seen.every((r) => r.headers['if-none-match'] === undefined)).toBe(true);
    const before = asked().total;

    vi.setSystemTime(Date.now() + VIEW_STALE_MS + 1_000);
    await showAgain(client);

    // The account, the view and the curve on show, each once more, each under its validator and
    // unchanged.
    expect(asked().total).toBe(before + 3);
    const again = api.seen.slice(before);
    expect(again.map((r) => r.path.split('?')[0]).sort()).toEqual(['/me', '/view', '/view/series']);
    expect(again.every((r) => r.headers['if-none-match']?.startsWith('W/'))).toBe(true);
    expect(api.notModified).toBe(3);
  });

  it('shows the rows another tab wrote, once the view has gone stale and is shown again', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
    const { client } = await open('/payouts');
    const before = viewBody(served()).view.payouts.income.total;
    expect(document.body.textContent).toContain(makeFormat('uk').money(before));

    // Another tab recorded a payout: the dataset is at another version, and the figure moves.
    api.rows.transactions.push({
      id: '5eed0000-0000-4000-8000-0000000000ff',
      date: TODAY,
      type: 'interest_payout',
      assetId: SEED.assets[2].id,
      amount: 1_000,
    });
    api.version += 1;
    vi.setSystemTime(Date.now() + VIEW_STALE_MS + 1_000);
    await showAgain(client);

    const after = viewBody({ ...served(), transactions: api.rows.transactions }).view.payouts.income
      .total;
    expect(after).not.toBe(before);
    await waitFor(() => expect(document.body.textContent).toContain(makeFormat('uk').money(after)));
  });
});

describe('the shell and the account’s settings', () => {
  const patches = () => api.seen.filter((r) => r.method === 'PATCH');

  it('sends a change made while it is mounted as a merge patch naming the field', async () => {
    await open('/overview');

    act(() => useSettings.getState().setPeriod('3m'));

    await waitFor(() => expect(patches()).toHaveLength(1), { timeout: 3_000 });
    expect(patches()[0].body).toBe(JSON.stringify({ period: '3m' }));
  });

  it('sends nothing for a change made once it has gone', async () => {
    await open('/overview');
    cleanup();

    useSettings.getState().setPeriod('3m');
    await new Promise((resolve) => setTimeout(resolve, 800));

    expect(patches()).toEqual([]);
  });
});

describe('a page the account’s answer changes the settings of', () => {
  /** The account's settings change under a page that is open, and `/me` is read again. */
  async function answers(client: QueryClient, settings: object) {
    api.settings = JSON.stringify(settings);
    await act(async () => {
      await client.invalidateQueries({ queryKey: meKey });
    });
    await settle(client);
  }

  const leadField = () => document.getElementById('reminder-lead-days') as HTMLInputElement;

  it('moves no focus when the first answer collapses the rail', async () => {
    useSettings.setState({ sidebarCollapsed: false });
    api.settings = JSON.stringify({ sidebarCollapsed: true });

    await open('/settings');

    expect(useSettings.getState().sidebarCollapsed).toBe(true);
    expect(document.activeElement?.tagName).toBe('BODY');
  });

  it('moves no focus out of a field when a later answer collapses the rail', async () => {
    api.settings = JSON.stringify({ sidebarCollapsed: false });
    const { client } = await open('/settings');
    leadField().focus();
    expect(document.activeElement?.id).toBe('reminder-lead-days');

    await answers(client, { sidebarCollapsed: true });

    expect(useSettings.getState().sidebarCollapsed).toBe(true);
    expect(document.activeElement?.id).toBe('reminder-lead-days');
  });

  it('names no control for a change that leaves the rail where it was, though focus is in the sidebar', async () => {
    useSettings.setState({ sidebarCollapsed: true });
    api.settings = JSON.stringify({ sidebarCollapsed: true });
    const { client } = await open('/settings');
    document.getElementById(NAV_TRIGGER_ID)?.focus();
    expect(document.activeElement?.closest('#app-sidebar')).not.toBeNull();
    act(() => useSettings.getState().setCurrency('USD'));
    // Below the breakpoint the dock's «Ще» carries the id the rail's did.
    breakpoint.desktop = false;
    await act(async () => breakpoint.listeners.forEach((listener) => listener()));
    expect(document.getElementById('app-sidebar')).toBeNull();
    leadField().focus();

    await answers(client, { sidebarCollapsed: false });

    expect(useSettings.getState().sidebarCollapsed).toBe(false);
    expect(document.activeElement?.id).toBe('reminder-lead-days');
  });

  it('moves focus to the rail’s control when a later answer collapses the rail under the panel’s collapse control', async () => {
    api.settings = JSON.stringify({ sidebarCollapsed: false });
    const { client } = await open('/settings');
    document.getElementById(SIDEBAR_COLLAPSE_ID)?.focus();
    expect(document.activeElement?.id).toBe(SIDEBAR_COLLAPSE_ID);

    await answers(client, { sidebarCollapsed: true });

    expect(useSettings.getState().sidebarCollapsed).toBe(true);
    expect(document.activeElement?.id).toBe(NAV_TRIGGER_ID);
  });

  it('moves focus to the rail’s control when a later answer collapses the rail under a link of the panel', async () => {
    api.settings = JSON.stringify({ sidebarCollapsed: false });
    const { client } = await open('/settings');
    (document.querySelector('#app-sidebar a') as HTMLElement).focus();
    expect(document.activeElement?.closest('#app-sidebar')).not.toBeNull();

    await answers(client, { sidebarCollapsed: true });

    expect(document.activeElement?.id).toBe(NAV_TRIGGER_ID);
  });

  it('moves focus to the panel’s collapse control when a later answer expands the rail under the rail’s control', async () => {
    useSettings.setState({ sidebarCollapsed: true });
    api.settings = JSON.stringify({ sidebarCollapsed: true });
    const { client } = await open('/settings');
    document.getElementById(NAV_TRIGGER_ID)?.focus();
    expect(document.activeElement?.id).toBe(NAV_TRIGGER_ID);

    await answers(client, { sidebarCollapsed: false });

    expect(useSettings.getState().sidebarCollapsed).toBe(false);
    expect(document.activeElement?.id).toBe(SIDEBAR_COLLAPSE_ID);
  });

  it('moves focus to the control that replaces the one the person pressed', async () => {
    await open('/settings');

    fireEvent.click(document.getElementById(SIDEBAR_COLLAPSE_ID) as HTMLElement);
    await waitFor(() => expect(document.activeElement?.id).toBe(NAV_TRIGGER_ID));
    fireEvent.click(document.getElementById(NAV_TRIGGER_ID) as HTMLElement);

    await waitFor(() => expect(document.activeElement?.id).toBe(SIDEBAR_COLLAPSE_ID));
  });

  it('shows the lead time of the first answer, not the copy’s', async () => {
    useSettings.setState({ reminderLeadDays: 21 });
    api.settings = JSON.stringify({ reminderLeadDays: 14 });

    await open('/settings');

    expect(useSettings.getState().reminderLeadDays).toBe(14);
    expect(leadField().value).toBe('14');
  });

  it('shows the lead time of a later answer, and drops an entry the field refused', async () => {
    const { client } = await open('/settings');
    fireEvent.change(leadField(), { target: { value: 'x' } });
    expect(leadField().getAttribute('aria-invalid')).toBe('true');

    await answers(client, { reminderLeadDays: 14 });

    expect(leadField().value).toBe('14');
    expect(leadField().getAttribute('aria-invalid')).toBe('false');
  });

  it('leaves what the person types as typed, where it is a lead time', async () => {
    await open('/settings');

    fireEvent.change(leadField(), { target: { value: '014' } });

    expect(useSettings.getState().reminderLeadDays).toBe(14);
    expect(leadField().value).toBe('014');
  });
});
