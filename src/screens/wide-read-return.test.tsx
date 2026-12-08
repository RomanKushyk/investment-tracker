// @vitest-environment jsdom
// A wide read's placeholder delay is the read's, not its screen's (*Cloud target*): a person who
// leaves the screen while the read is out and comes back while it still is sees the boxes
// `PLACEHOLDER_AFTER_MS` after the read began, or at once once that has passed; a read that answered
// meanwhile shows its content; a new read counts its own delay.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SETTINGS_DEFAULTS } from '@quirenote/core/settings';
import { TEST_LEDGERS } from '@quirenote/core/view/test-ledgers';
import { balancesOf, dayOf, seriesOf, viewOf } from '../__fixtures__/stored-view';
import { accountKey, meKey } from '../lib/me-key';
import type { AccountData, MeData } from '../lib/repository';

const seed = TEST_LEDGERS.find((l) => l.name === 'seed')!.input;
const TABLES = { assets: seed.assets, snapshots: seed.snapshots, transactions: seed.transactions };
const ME: MeData = {
  userId: 'u',
  email: 'u@example.com',
  role: 'user',
  settings: SETTINGS_DEFAULTS,
};
const ACCOUNT: AccountData = {
  memberSince: seed.today,
  googleLinked: false,
  passwordSet: true,
  assets: seed.assets.length,
  transactions: seed.transactions.length,
};

// Every read the screens make, each held until its case lets it through.
let gate: Promise<void> = Promise.resolve();
vi.mock('../lib/api', () => ({
  repo: {
    readMe: vi.fn(),
    readAccount: vi.fn(),
    readSeries: vi.fn(),
    readBalances: vi.fn(),
    readDay: vi.fn(),
    saveSnapshot: vi.fn(),
  },
  settingsCopy: { start: () => () => {} },
}));
vi.mock('../auth/app', async (actual) => ({
  ...(await actual<typeof import('../auth/app')>()),
  useSessionStatus: () => 'signedIn',
  useGoogle: () => false,
  tabStorage: () => undefined,
}));
vi.mock('../auth/passkey', async (actual) => ({
  ...(await actual<typeof import('../auth/passkey')>()),
  listPasskeys: vi.fn(),
}));
// The charts are not what is measured, and jsdom lays nothing out for them.
vi.mock('../components/charts/YieldLines', () => ({
  YieldLines: () => <div data-testid="curve" />,
}));
vi.mock('../components/charts/YieldPanels', () => ({
  YieldPanels: () => <div data-testid="curve" />,
}));
vi.mock('../components/charts/BalancesArea', () => ({ BalancesArea: () => null }));
vi.mock('../components/charts/AttributeChart', async (actual) => ({
  ...(await actual<typeof import('../components/charts/AttributeChart')>()),
  AttributeChart: () => <div data-testid="curve" />,
}));
vi.mock('../hooks/useIsDesktop', () => ({
  useIsDesktop: () => true,
  subscribeToBreakpoint: () => () => {},
}));
vi.mock('../components/ui/Scroller', () => ({
  Scroller: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('../app/keyboard-inset', () => ({ useKeyboardOpen: () => false }));
vi.mock('sonner', () => ({
  Toaster: () => null,
  toast: Object.assign(vi.fn(), {
    error: vi.fn(),
    success: vi.fn(),
    info: vi.fn(),
    dismiss: vi.fn(),
  }),
}));

// Set before the screens load: the persisted stores read `localStorage` as they load.
const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
vi.stubGlobal('__APP_VERSION__', '0.0.0');
vi.stubGlobal('matchMedia', (query: string) => ({
  matches: false,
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

const { repo } = await import('../lib/api');
const { listPasskeys } = await import('../auth/passkey');
const { passkeysKey } = await import('../hooks/usePasskeys');
const { PLACEHOLDER_AFTER_MS, timeReads } = await import('../hooks/loading');
const { balancesQuery, meQuery, viewKey } = await import('../hooks/queries');
const { useDraft } = await import('../state/draft');
const { Balances } = await import('./Balances');
const { Yield } = await import('./Yield');
const { Attributes } = await import('./Attributes');
const { DailyQuotes } = await import('./DailyQuotes');
const { Profile } = await import('./Profile');

// Two days the view does not carry, so the quotes screen reads each on its own.
const [OTHER_DAY, LATER_DAY] = [...new Set(seed.snapshots.map((s) => s.date))].filter(
  (d) => d !== seed.today,
);

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
  });
  vi.mocked(repo.readMe).mockImplementation(async () => ME);
  vi.mocked(repo.readAccount).mockImplementation(async () => {
    await gate;
    return ACCOUNT;
  });
  vi.mocked(repo.readSeries).mockImplementation(async (period) => {
    await gate;
    return seriesOf(TABLES, period, seed.today);
  });
  vi.mocked(repo.readBalances).mockImplementation(async (page) => {
    await gate;
    return balancesOf(TABLES, page, seed.today);
  });
  vi.mocked(repo.readDay).mockImplementation(async (date) => {
    await gate;
    return dayOf(TABLES, date);
  });
  vi.mocked(listPasskeys).mockImplementation(async () => {
    await gate;
    return { kind: 'passkeys', passkeys: [] };
  });
  useDraft.setState({ date: '', quotes: {}, origins: {} });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  gate = Promise.resolve();
});

const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

function hold() {
  let release!: () => void;
  gate = new Promise<void>((r) => (release = r));
  return () => act(async () => release());
}

/** A client as the app's: the view and the caller in hand, and its reads timed. */
function appClient(seedIt?: (client: QueryClient) => void) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  timeReads(client.getQueryCache());
  client.setQueryData(meKey, ME);
  client.setQueryData(viewKey, viewOf(TABLES, seed.today));
  seedIt?.(client);
  return client;
}

/** The screen on `client`, which can be left (unmounted, its reads still out) and come back to. */
function open(client: QueryClient, screenElement: ReactNode) {
  const shown = (el: ReactNode) => (
    <QueryClientProvider client={client}>
      <MemoryRouter>{el}</MemoryRouter>
    </QueryClientProvider>
  );
  const view = render(shown(screenElement));
  return {
    container: view.container,
    leave: () => view.rerender(shown(null)),
    back: () => view.rerender(shown(screenElement)),
  };
}

// A drawn placeholder: a busy box not laid out unseen. A busy button is no box.
const busy = (root: HTMLElement) =>
  root.querySelector('[aria-busy="true"]:not(.invisible):not(button)') !== null;
const passkeysHeld = (root: HTMLElement) =>
  [...root.querySelectorAll('[data-placeholder="passkey"]')].some((b) => !b.closest('.invisible'));

const SCREENS: {
  name: string;
  element: ReactNode;
  seed?: (client: QueryClient) => void;
  before?: () => void;
  held?: (root: HTMLElement) => boolean;
}[] = [
  { name: "Balances' table", element: <Balances /> },
  { name: "Yield's curve", element: <Yield /> },
  { name: "/attributes' curve", element: <Attributes /> },
  {
    name: "the quotes screen's day",
    element: <DailyQuotes />,
    before: () => useDraft.setState({ date: OTHER_DAY }),
  },
  { name: "Profile's account", element: <Profile /> },
  {
    name: "Profile's passkeys",
    element: <Profile />,
    seed: (client) => client.setQueryData(accountKey, ACCOUNT),
    held: passkeysHeld,
  },
];

describe.each(SCREENS)('$name', ({ element, seed: seedIt, before, held = busy }) => {
  it('left part way through the delay and come back to, shows its boxes a second after its read began', async () => {
    before?.();
    hold();
    const client = appClient(seedIt);
    const screen = open(client, element);
    await tick(200);
    expect(held(screen.container)).toBe(false);
    screen.leave();
    await tick(50);
    screen.back();
    await tick(PLACEHOLDER_AFTER_MS - 250 - 1);
    expect(held(screen.container)).toBe(false);
    await tick(1);
    expect(held(screen.container)).toBe(true);
  });

  // The signed delay as a literal (`motion.md` P3), counted by `useHold` from the read's start.
  it('shows its boxes a second after its read began, through a leave and a return: not at 999 ms', async () => {
    before?.();
    hold();
    const screen = open(appClient(seedIt), element);
    await tick(200);
    screen.leave();
    await tick(50);
    screen.back();
    await tick(749);
    expect(held(screen.container)).toBe(false);
    await tick(1);
    expect(held(screen.container)).toBe(true);
  });

  it('come back to once the delay has passed, shows its boxes at once', async () => {
    before?.();
    hold();
    const client = appClient(seedIt);
    const screen = open(client, element);
    await tick(100);
    screen.leave();
    await tick(PLACEHOLDER_AFTER_MS + 100);
    screen.back();
    await tick(0);
    expect(held(screen.container)).toBe(true);
  });
});

describe('a read that answered or began again', () => {
  it('answered while the person was away: the table on return, and no placeholder', async () => {
    const release = hold();
    const client = appClient();
    const screen = open(client, <Balances />);
    await tick(200);
    screen.leave();
    await release();
    await tick(50);
    screen.back();
    for (let t = 0; t < 1000; t += 50) {
      await tick(50);
      expect(busy(screen.container)).toBe(false);
    }
    expect(screen.container.querySelectorAll('tbody tr').length).toBeGreaterThan(0);
  });

  it('another day counts its own delay, taking nothing of the last day’s clock', async () => {
    useDraft.setState({ date: OTHER_DAY });
    hold();
    const screen = open(appClient(), <DailyQuotes />);
    await tick(250);
    act(() => useDraft.setState({ date: LATER_DAY }));
    await tick(PLACEHOLDER_AFTER_MS - 1);
    expect(busy(screen.container)).toBe(false);
    await tick(1);
    expect(busy(screen.container)).toBe(true);
  });

  it('a read after an account change counts its own delay', async () => {
    const release = hold();
    const client = appClient();
    const screen = open(client, <Balances />);
    await release();
    await tick(1000);
    expect(busy(screen.container)).toBe(false);
    hold();
    await act(async () => void client.resetQueries({ queryKey: balancesQuery.queryKey }));
    await tick(PLACEHOLDER_AFTER_MS - 1);
    expect(busy(screen.container)).toBe(false);
    await tick(1);
    expect(busy(screen.container)).toBe(true);
  });
});

describe('Profile, which waits on the caller, the account and the passkeys', () => {
  it('counts from the earliest of its reads still out: a `/me` out since load', async () => {
    hold();
    const client = appClient();
    client.removeQueries({ queryKey: meKey });
    vi.mocked(repo.readMe).mockImplementation(async () => {
      await gate;
      return ME;
    });
    void act(() => void client.fetchQuery(meQuery));
    await tick(200);
    const screen = open(client, <Profile />);
    await tick(PLACEHOLDER_AFTER_MS - 200 - 1);
    expect(busy(screen.container)).toBe(false);
    await tick(1);
    expect(busy(screen.container)).toBe(true);
  });

  it('takes nothing of a passkeys read reset while nobody watched it', async () => {
    const release = hold();
    const client = appClient((c) => c.setQueryData(accountKey, ACCOUNT));
    const screen = open(client, <Profile />);
    await tick(100);
    screen.leave();
    await release();
    await tick(900);
    await act(async () => void client.resetQueries({ queryKey: passkeysKey }));
    hold();
    screen.back();
    await tick(PLACEHOLDER_AFTER_MS - 1);
    expect(passkeysHeld(screen.container)).toBe(false);
    await tick(1);
    expect(passkeysHeld(screen.container)).toBe(true);
  });

  it('counts from the account’s read, not from a `/me` read again while its answer is in hand', async () => {
    hold();
    const client = appClient();
    vi.mocked(repo.readMe).mockImplementation(async () => {
      await gate;
      return ME;
    });
    void act(() => void client.fetchQuery({ ...meQuery, staleTime: 0 }));
    await tick(200);
    expect(client.getQueryState(meKey)?.fetchStatus).toBe('fetching');
    const screen = open(client, <Profile />);
    await tick(PLACEHOLDER_AFTER_MS - 1);
    expect(busy(screen.container)).toBe(false);
    await tick(1);
    expect(busy(screen.container)).toBe(true);
  });
});
