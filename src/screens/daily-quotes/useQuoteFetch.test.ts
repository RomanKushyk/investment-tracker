// @vitest-environment jsdom
// One local store (#404): the Fetch quotes button waits on the feed and on a linked asset, and on
// no profile's dataset, so a linked asset on a fresh profile reads `idle` and a press reaches it.
import fixture from '@quirenote/core/inzhur/__fixtures__/assets-sample.json';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { toast } from 'sonner';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { todayIso } from '@quirenote/core/dates';
import { inputValue } from '@quirenote/core/money';
import type { Asset } from '@quirenote/core/types';
import { inzhurKeys, useInzhurAssets } from '../../hooks/useInzhurAssets';
import { useDraft } from '../../state/draft';
import { useQuoteFetch } from './useQuoteFetch';

// The draft store persists on every fill, and the node run has no localStorage (`draft.test.ts`).
vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
});

const linked: Asset = {
  id: 'reit',
  name: 'Inzhur REIT',
  code: 'RE',
  colorKey: 'reit',
  yieldType: 'div_cap',
  expectedPct: 14,
  targetPct: 40,
  payoutSchedule: 'monthly',
  firstPurchase: '2026-02-03',
  createdAt: '2026-02-03T10:00:00',
  inzhur: { kind: 'fund', ref: 'inzhur-reit', units: 6164 },
};

/** The fixture's REIT `sell` × the 6164 units, the figure `fetch-quotes.test.ts` pins. */
const REIT_FILL = inputValue(68660.18, 2);

/** A day before today for good: the feed is struck for today, so it has no use for this one. */
const ANOTHER_DAY = '2026-02-03';

function mount(
  assets: Asset[],
  today = todayIso(),
  cached?: { payload: unknown; fetchedAt: string },
) {
  // No backoff: the feed query keeps its own `retry`, so a failure runs out at once.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
  // The last good fetch, as the device cache would hold it; its query never re-reads while fresh.
  if (cached) client.setQueryData(inzhurKeys.lastFetch, cached);
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  // The ledger the screen renders with; a test changes it and rerenders, as a write would.
  const ledger = { units: { reit: 6164 } as Record<string, number> };
  const hook = renderHook(() => useQuoteFetch(assets, ledger.units, [], today), { wrapper });
  return { ...hook, client, ledger };
}

/** Lets a press that was going to fetch reach the mock and fill before anything is read. */
const flush = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useDraft.getState().setDate('');
});

describe('useQuoteFetch on a fresh profile', () => {
  it('reads idle for a linked asset, and unlinked for none', () => {
    expect(mount([linked]).result.current.state).toBe('idle');
    expect(mount([{ ...linked, inzhur: undefined }]).result.current.state).toBe('unlinked');
  });

  it('reaches the feed when pressed', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => Response.json(fixture));
    const { result } = mount([linked]);

    result.current.fetchQuotes();

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  });

  it('on today set as the date, as the screen sets it, reads idle and a press fills', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json(fixture));
    useDraft.getState().setDate(todayIso());
    const { result } = mount([linked]);

    expect(result.current.state).toBe('idle');
    result.current.fetchQuotes();

    await waitFor(() => expect(useDraft.getState().quotes.reit).toBe(REIT_FILL));
  });

  it('on today, a press fills the empty linked row with units × sell', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json(fixture));
    const { result } = mount([linked]);

    result.current.fetchQuotes();

    await waitFor(() => expect(useDraft.getState().quotes.reit).toBe(REIT_FILL));
  });
});

describe('useQuoteFetch on a date other than today', () => {
  // The feed's price is struck for today (#435): on any other day the button is gated, a press
  // reaches no feed, and nothing is filled — the day would otherwise store today's price as its own.
  it('gates the button, and a press neither fetches nor fills', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => Response.json(fixture));
    useDraft.getState().setDate(ANOTHER_DAY);
    const { result } = mount([linked]);

    expect(result.current.state).toBe('otherDay');

    result.current.fetchQuotes();
    await flush();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(useDraft.getState().quotes.reit).toBeUndefined();
  });

  it('fills nothing when the date moved off today while the feed was in flight', async () => {
    let land: (value: Response) => void = () => {};
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => new Promise<Response>((resolve) => (land = resolve)));
    const { result } = mount([linked]);

    result.current.fetchQuotes();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    act(() => useDraft.getState().setDate(ANOTHER_DAY));
    land(Response.json(fixture));

    await waitFor(() => expect(result.current.feedFetchedAt).toBeDefined());
    await flush();
    expect(useDraft.getState().quotes.reit).toBeUndefined();
  });

  it('neither shows nor accepts an offer made on today', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json(fixture));
    useDraft.getState().setDate(todayIso());
    useDraft.getState().setQuote('reit', '1');
    const { result } = mount([linked]);

    result.current.fetchQuotes();
    await waitFor(() => expect(result.current.offerFor(linked)).toBeDefined());
    // The screen's prefill writes the other day's saved quote back as the user's own.
    act(() => {
      useDraft.getState().setDate(ANOTHER_DAY);
      useDraft.getState().setQuote('reit', '2');
    });

    expect(result.current.offerFor(linked)).toBeUndefined();
    act(() => result.current.acceptOffer('reit'));
    expect(useDraft.getState().quotes.reit).toBe('2');
  });

  it('raises no failure toast for a fetch that fails after the date moved off today', async () => {
    let fail: (reason: unknown) => void = () => {};
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementationOnce(() => new Promise<Response>((_, reject) => (fail = reject)))
      .mockImplementation(() => Promise.reject(new TypeError('offline')));
    const failure = vi.spyOn(toast, 'error');
    const { result, client } = mount([linked]);

    result.current.fetchQuotes();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    act(() => useDraft.getState().setDate(ANOTHER_DAY));
    fail(new TypeError('offline'));
    // On the query, not the button: the button reads `otherDay` the moment the date moves.
    await waitFor(() => expect(client.getQueryState(inzhurKeys.assets)?.status).toBe('error'));
    await flush();

    expect(failure).not.toHaveBeenCalled();
  });

  it('dismisses the failure toast when the date leaves today', () => {
    const dismiss = vi.spyOn(toast, 'dismiss');
    const { rerender } = mount([linked]);
    expect(dismiss).not.toHaveBeenCalledWith('fetch-failed');

    act(() => useDraft.getState().setDate(ANOTHER_DAY));
    rerender();

    expect(dismiss).toHaveBeenCalledWith('fetch-failed');
  });
});

describe('the failure toast', () => {
  // A3: the cache offer must not vanish unread, so it stays until used or closed.
  it('offers the cache on a toast that stays until it is used or closed', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
      Promise.reject(new TypeError('offline')),
    );
    const failure = vi.spyOn(toast, 'error');
    const { result } = mount([linked], todayIso(), {
      payload: fixture,
      fetchedAt: new Date().toISOString(),
    });

    result.current.fetchQuotes();
    await waitFor(() => expect(failure).toHaveBeenCalledTimes(1));

    const options = failure.mock.calls[0]![1]!;
    expect(options.action, 'no cache was offered').toBeDefined();
    expect(options.duration).toBe(Infinity);
    expect(options.closeButton).toBe(true);
  });

  // A failure toast that stays must not outlive what it speaks for: a fetch that lands answers it,
  // and its action acts on the screen as it is now, or not at all once the screen has gone.
  /** Presses the action a toast was raised with, as sonner's button would. */
  const pressAction = (action: unknown) => {
    expect(action, 'the toast carries no action').toHaveProperty('onClick');
    (action as { onClick: (event: never) => void }).onClick({} as never);
  };
  const CACHED = () => ({ payload: fixture, fetchedAt: new Date().toISOString() });
  const offline = () => Promise.reject(new TypeError('offline'));

  it('dismisses the failure toast once a later fetch lands, and not before', async () => {
    let land: (value: Response) => void = () => {};
    vi.spyOn(globalThis, 'fetch')
      .mockImplementationOnce(offline)
      .mockImplementationOnce(offline)
      .mockImplementation(() => new Promise<Response>((resolve) => (land = resolve)));
    const failure = vi.spyOn(toast, 'error');
    const dismiss = vi.spyOn(toast, 'dismiss');
    const { result } = mount([linked], todayIso(), CACHED());

    result.current.fetchQuotes();
    await waitFor(() => expect(failure).toHaveBeenCalledTimes(1));
    result.current.fetchQuotes();
    await flush();
    expect(dismiss, 'the offer left before the fetch answered').not.toHaveBeenCalledWith(
      'fetch-failed',
    );
    land(Response.json(fixture));

    await waitFor(() => expect(useDraft.getState().quotes.reit).toBe(REIT_FILL));
    expect(dismiss).toHaveBeenCalledWith('fetch-failed');
  });

  it('dismisses the failure toast when the screen goes', () => {
    const dismiss = vi.spyOn(toast, 'dismiss');
    const { unmount } = mount([linked]);
    expect(dismiss).not.toHaveBeenCalledWith('fetch-failed');

    unmount();

    expect(dismiss).toHaveBeenCalledWith('fetch-failed');
  });

  it('applies the cache against the ledger as it is when the action is pressed', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(offline);
    const failure = vi.spyOn(toast, 'error');
    const { result, rerender, ledger } = mount([linked], todayIso(), CACHED());

    result.current.fetchQuotes();
    await waitFor(() => expect(failure).toHaveBeenCalledTimes(1));
    ledger.units = { reit: 1000 };
    rerender();
    act(() => pressAction(failure.mock.calls[0]![1]!.action));

    // The fixture's REIT `sell` × the 1000 units held now, not the 6164 held at the failure.
    expect(useDraft.getState().quotes.reit).toBe(inputValue(11138.9, 2));
  });

  it('does nothing from the cache action once the screen has gone', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(offline);
    const failure = vi.spyOn(toast, 'error');
    const { result, unmount } = mount([linked], todayIso(), CACHED());

    result.current.fetchQuotes();
    await waitFor(() => expect(failure).toHaveBeenCalledTimes(1));
    unmount();
    act(() => pressAction(failure.mock.calls[0]![1]!.action));

    expect(useDraft.getState().quotes.reit).toBeUndefined();
  });

  // Its last observer gone, the query cancels the fetch, which reads as no feed: not a failure.
  it('raises no failure toast for a fetch the screen cancelled by going', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => new Promise<Response>(() => {}));
    const failure = vi.spyOn(toast, 'error');
    const { result, unmount } = mount([linked], todayIso(), CACHED());

    result.current.fetchQuotes();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    unmount();
    await flush();

    expect(failure).not.toHaveBeenCalled();
    expect(useDraft.getState().quotes.reit).toBeUndefined();
  });

  // Another screen still reading the feed keeps the query alive, so the feed lands after this one
  // has gone, against a ledger it no longer shows.
  it('fills nothing from a feed that lands after the screen has gone', async () => {
    let land: (value: Response) => void = () => {};
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => new Promise<Response>((resolve) => (land = resolve)));
    const { result, unmount, client } = mount([linked], todayIso(), CACHED());
    renderHook(() => useInzhurAssets(), {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client }, children),
    });

    result.current.fetchQuotes();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    unmount();
    land(Response.json(fixture));

    await waitFor(() => expect(client.getQueryState(inzhurKeys.assets)?.status).toBe('success'));
    await flush();
    expect(useDraft.getState().quotes.reit).toBeUndefined();
  });
});
