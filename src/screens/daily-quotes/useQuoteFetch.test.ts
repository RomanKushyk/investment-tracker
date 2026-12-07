// @vitest-environment jsdom
// The Fetch quotes press reads the archive through the user API, never the provider (#844): the
// app's own client, session and repository over the fake of the API, its `/view/quotes` answered
// from the archive's rows each test sets.
import fixture from '@quirenote/core/inzhur/__fixtures__/assets-sample.json';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { toast } from 'sonner';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { kyivDateIso, todayIso } from '@quirenote/core/dates';
import { parseAssetsFeed } from '@quirenote/core/inzhur/parse';
import { inputValue } from '@quirenote/core/money';
import type { Asset } from '@quirenote/core/types';
import type { ArchiveQuotes, QuoteRow } from '@quirenote/core/view/serve';
import { fakeApi } from '../../__fixtures__/fake-api';

// Set before the stores and the session load: they read `localStorage` as they do.
const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});

const linked: Asset = {
  id: 'reit',
  name: 'Inzhur REIT',
  code: 'RE',
  colorKey: 'c1',
  yieldType: 'div_cap',
  expectedPct: 14,
  targetPct: 40,
  payoutSchedule: 'monthly',
  firstPurchase: '2026-02-03',
  createdAt: '2026-02-03T10:00:00',
  inzhur: { kind: 'fund', ref: 'inzhur-reit', units: 6164 },
};

/** A day before today for good: the archive's quote is today's, so it has no use for this one. */
const ANOTHER_DAY = '2026-02-03';
const UNITS = 6164;
const MORNING = '2026-12-02T01:00:00.000Z';

const sell = (price: number, observedAt = MORNING, ref = 'inzhur-reit'): QuoteRow => ({
  ref,
  basis: 'sell',
  price,
  returnRateBuy: null,
  returnRateSell: null,
  status: null,
  observedAt,
});
const archive = (today: QuoteRow[], earlier: ArchiveQuotes['earlier'] = []): ArchiveQuotes => ({
  today,
  terms: [],
  earlier,
});
/** units × sell, as the draft takes it. */
const filled = (price: number, units = UNITS) =>
  inputValue(Math.round(units * price * 100) / 100, 2);

/** The day the fake API answers for, and the screen's: read once, so a test that moves the clock
 *  moves neither. */
const TODAY = todayIso();
const api = fakeApi({ assets: [linked] }, { today: TODAY });
// What the press's read meets on its way: nothing (the fake answers), a hold until released, or
// a lost connection. The provider is never reached: any request to it is recorded and refused.
type Outcome = 'pass' | 'offline';
type Gate = Outcome | { held: Promise<Outcome> };
let gate: Gate = 'pass';
const provider: string[] = [];
const urlOf = (input: RequestInfo | URL) =>
  typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = urlOf(input);
  if (url.includes('inzhur.reit')) {
    provider.push(url);
    throw new TypeError('Failed to fetch');
  }
  if (url.includes('/view/quotes')) {
    const now = gate;
    const outcome = typeof now === 'string' ? now : await now.held;
    if (outcome === 'offline') throw new TypeError('Failed to fetch');
  }
  return api.fetch(input, init);
});
afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const { queryClient, repo } = await import('../../lib/api');
const { session } = await import('../../auth/app');
const { useDraft } = await import('../../state/draft');
const { useQuoteFetch } = await import('./useQuoteFetch');

const reads = () => api.seen.filter((r) => r.path === '/view/quotes');

/** Holds the next read until released, which answers it or loses it. */
function hold(): (outcome?: Outcome) => void {
  let settle: (outcome: Outcome) => void = () => {};
  gate = { held: new Promise<Outcome>((resolve) => (settle = resolve)) };
  return (outcome = 'pass') => {
    gate = outcome;
    settle(outcome);
  };
}

async function mount(assets: Asset[] = [linked], today = TODAY) {
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  // The ledger the screen renders with; a test changes it and rerenders, as a write would.
  const ledger = { units: { reit: UNITS } as Record<string, number> };
  const hook = renderHook(() => useQuoteFetch(assets, ledger.units, [], today), { wrapper });
  // The screen's own read on opening, before anything is pressed.
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
  return { ...hook, ledger };
}

/** Presses and waits until the read it sent has answered. */
async function press(fetchQuotes: () => void) {
  const before = reads().length;
  act(() => fetchQuotes());
  await waitFor(() => expect(reads().length).toBe(before + 1));
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
  await flush();
}

/** Lets a press settle before anything is read. */
const flush = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));

beforeEach(async () => {
  kept.clear();
  api.rows = structuredClone({ assets: [linked], transactions: [], prices: [] });
  api.quotes = archive([sell(11.14)]);
  api.role = 'user';
  api.signedIn = true;
  api.seen.length = 0;
  api.notModified = 0;
  gate = 'pass';
  provider.length = 0;
  queryClient.clear();
  repo.forget();
  await session.respond({});
  // The transport's retries wait a random share of their window: none, here.
  vi.spyOn(Math, 'random').mockReturnValue(0);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  useDraft.setState(useDraft.getInitialState(), true);
});

describe('a press reads the archive', () => {
  it('reads idle for a linked asset, and unlinked for none', async () => {
    expect((await mount()).result.current.state).toBe('idle');
    expect((await mount([{ ...linked, inzhur: undefined }])).result.current.state).toBe('unlinked');
  });

  it("sends no request to inzhur.reit, and fills the row with units × the archive's sell", async () => {
    const { result } = await mount();

    await press(result.current.fetchQuotes);

    expect(useDraft.getState().quotes.reit).toBe(filled(11.14));
    expect(provider).toEqual([]);
  });

  it('on today set as the date, as the screen sets it, reads idle and a press fills', async () => {
    useDraft.getState().setDate(TODAY);
    const { result } = await mount();

    expect(result.current.state).toBe('idle');
    await press(result.current.fetchQuotes);

    expect(useDraft.getState().quotes.reit).toBe(filled(11.14));
  });

  it('fills nothing on opening: only a press fills', async () => {
    await mount();

    expect(reads()).toHaveLength(1);
    expect(useDraft.getState().quotes.reit).toBeUndefined();
  });
});

describe('every press sends a request', () => {
  it('fills at 12:00 the price a check rewrote after an 08:00 press', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-02T06:00:00.000Z')); // 08:00 Kyiv
    const { result } = await mount();
    await press(result.current.fetchQuotes);
    expect(useDraft.getState().quotes.reit).toBe(filled(11.14));

    // The 10:00 check rewrites the row in place.
    api.quotes = archive([sell(11.2, '2026-12-02T08:00:00.000Z')]);
    vi.setSystemTime(new Date('2026-12-02T10:00:00.000Z')); // 12:00 Kyiv
    await press(result.current.fetchQuotes);

    expect(useDraft.getState().quotes.reit).toBe(filled(11.2));
  });

  it('sends the validator it holds, so an unchanged answer is a 304', async () => {
    const { result } = await mount();
    await press(result.current.fetchQuotes);
    const before = api.notModified;

    await press(result.current.fetchQuotes);

    expect(reads().at(-1)!.headers['if-none-match']).toBeDefined();
    expect(api.notModified).toBe(before + 1);
    expect(useDraft.getState().quotes.reit).toBe(filled(11.14));
  });
});

describe("the archive's own time", () => {
  it('stamps the AUTO chip and the freshness line with when the row was observed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-02T10:00:00.000Z'));
    const observed = '2026-12-02T08:00:00.000Z';
    api.quotes = archive([sell(11.14, observed)]);
    const { result } = await mount();

    await press(result.current.fetchQuotes);

    expect(result.current.chipFor(linked)).toEqual({ chip: 'auto', at: observed });
    expect(result.current.freshness).toEqual({ state: 'fresh', at: observed });
  });
});

// tables.md «Перенесено»: a fetch fill fades the text in and zooms the chip, so a row learns which
// fill wrote it, a second press of the same answer included; an accepted offer is no fill.
describe('the fill a row was written by', () => {
  it('is numbered per press, the same answer pressed again included', async () => {
    const { result } = await mount();
    expect(result.current.fillFor(linked)).toBeUndefined();

    await press(result.current.fetchQuotes);
    expect(result.current.fillFor(linked)).toBe(1);

    await press(result.current.fetchQuotes);
    expect(result.current.fillFor(linked)).toBe(2);
  });

  it('is none for an accepted offer', async () => {
    api.quotes = archive([], [{ ref: 'inzhur-reit', asOf: '2026-11-28', price: 11 }]);
    const { result } = await mount();
    await press(result.current.fetchQuotes);

    act(() => result.current.acceptOffer('reit'));
    expect(useDraft.getState().quotes.reit).toBe(filled(11));
    expect(result.current.fillFor(linked)).toBeUndefined();
  });
});

describe('a ref with no row for today', () => {
  it("fills nothing and is offered the archive's latest earlier quote, dated", async () => {
    api.quotes = archive([], [{ ref: 'inzhur-reit', asOf: '2026-11-28', price: 11 }]);
    const { result } = await mount();

    await press(result.current.fetchQuotes);

    expect(useDraft.getState().quotes.reit).toBeUndefined();
    expect(result.current.offerFor(linked)).toEqual({
      value: UNITS * 11,
      stale: true,
      at: '2026-11-28',
    });
    act(() => result.current.acceptOffer('reit'));
    expect(useDraft.getState().quotes.reit).toBe(filled(11));
    expect(result.current.chipFor(linked)).toEqual({ chip: 'stale', at: '2026-11-28' });
  });
});

describe('the model note', () => {
  it("reads the archive's rates and schedule, held from the screen's opening read", async () => {
    const raw = parseAssetsFeed(fixture);
    const bondQuote = raw.entries.find(
      (e) => e.kind === 'bond' && e.returnRates?.sell !== undefined,
    )!;
    const bond: Asset = {
      ...linked,
      id: 'bond',
      inzhur: { kind: 'bond', ref: bondQuote.ref, units: 10 },
    };
    api.rows.assets = [bond];
    api.quotes = {
      today: [
        {
          ref: bondQuote.ref,
          basis: 'sell',
          price: bondQuote.sellUAH,
          returnRateBuy: bondQuote.returnRates?.buy ?? null,
          returnRateSell: bondQuote.returnRates!.sell!,
          status: null,
          observedAt: MORNING,
        },
      ],
      terms: [
        {
          ref: bondQuote.ref,
          maturity: bondQuote.maturity ?? null,
          paymentSchedule: bondQuote.paymentSchedule,
        },
      ],
      earlier: [],
    };
    const { result } = await mount([bond]);

    const entry = result.current.feed?.entries.find((e) => e.ref === bondQuote.ref);
    expect(entry?.returnRates?.sell).toBe(bondQuote.returnRates!.sell);
    expect(entry?.paymentSchedule).toEqual(bondQuote.paymentSchedule);
    expect(result.current.feedFetchedAt).toBe(MORNING);
    expect(kyivDateIso(new Date(result.current.feedFetchedAt!))).toBe('2026-12-02');
  });
});

describe('a press on a date other than today', () => {
  it('gates the button, and a press neither reads nor fills', async () => {
    useDraft.getState().setDate(ANOTHER_DAY);
    const { result } = await mount();
    const before = reads().length;

    expect(result.current.state).toBe('otherDay');
    act(() => result.current.fetchQuotes());
    await flush();

    expect(reads()).toHaveLength(before);
    expect(useDraft.getState().quotes.reit).toBeUndefined();
  });

  it('fills nothing when the date moved off today while the read was out', async () => {
    const { result } = await mount();
    const release = hold();

    act(() => result.current.fetchQuotes());
    await waitFor(() => expect(queryClient.isFetching()).toBe(1));
    act(() => useDraft.getState().setDate(ANOTHER_DAY));
    release();
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    await flush();

    expect(useDraft.getState().quotes.reit).toBeUndefined();
  });

  it('neither shows nor accepts an offer made on today', async () => {
    useDraft.getState().setDate(TODAY);
    useDraft.getState().setQuote('reit', '1');
    const { result } = await mount();

    await press(result.current.fetchQuotes);
    expect(result.current.offerFor(linked)).toBeDefined();
    // The screen's prefill writes the other day's saved quote back as the user's own.
    act(() => {
      useDraft.getState().setDate(ANOTHER_DAY);
      useDraft.getState().setQuote('reit', '2');
    });

    expect(result.current.offerFor(linked)).toBeUndefined();
    act(() => result.current.acceptOffer('reit'));
    expect(useDraft.getState().quotes.reit).toBe('2');
  });

  it('raises no failure toast for a read that fails after the date moved off today', async () => {
    const failure = vi.spyOn(toast, 'error');
    const { result } = await mount();
    const release = hold();

    act(() => result.current.fetchQuotes());
    await waitFor(() => expect(queryClient.isFetching()).toBe(1));
    act(() => useDraft.getState().setDate(ANOTHER_DAY));
    release('offline');
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    await flush();

    expect(failure).not.toHaveBeenCalled();
  });

  it('dismisses the failure toast when the date leaves today', async () => {
    const dismiss = vi.spyOn(toast, 'dismiss');
    const { rerender } = await mount();
    expect(dismiss).not.toHaveBeenCalledWith('fetch-failed');

    act(() => useDraft.getState().setDate(ANOTHER_DAY));
    rerender();

    expect(dismiss).toHaveBeenCalledWith('fetch-failed');
  });
});

describe('the failure toast', () => {
  /** Presses the action a toast was raised with, as sonner's button would. */
  const pressAction = (action: unknown) => {
    expect(action, 'the toast carries no action').toHaveProperty('onClick');
    (action as { onClick: (event: never) => void }).onClick({} as never);
  };

  /** Mounted with the opening read answered, then the connection lost and a press made. */
  async function failedPress() {
    const failure = vi.spyOn(toast, 'error');
    const hook = await mount();
    gate = 'offline';
    act(() => hook.result.current.fetchQuotes());
    await waitFor(() => expect(failure).toHaveBeenCalledTimes(1));
    return { ...hook, failure };
  }

  // A3: the held answer's offer must not vanish unread, so it stays until used or closed.
  it('offers the answer the screen holds, on a toast that stays until used or closed', async () => {
    const { failure } = await failedPress();

    const options = failure.mock.calls[0]![1]!;
    expect(options.action, 'no held answer was offered').toBeDefined();
    expect(options.duration).toBe(Infinity);
    expect(options.closeButton).toBe(true);
    expect(useDraft.getState().quotes.reit, 'the offer was applied unasked').toBeUndefined();
  });

  it('offers nothing when the screen holds no answer', async () => {
    gate = 'offline';
    const failure = vi.spyOn(toast, 'error');
    const { result } = await mount();

    act(() => result.current.fetchQuotes());
    await waitFor(() => expect(failure).toHaveBeenCalledTimes(1));

    expect(failure.mock.calls[0]![1]!.action).toBeUndefined();
  });

  it('applies the held answer under the stale chip, against the ledger as it is when pressed', async () => {
    const { result, rerender, ledger, failure } = await failedPress();
    ledger.units = { reit: 1000 };
    rerender();

    act(() => pressAction(failure.mock.calls[0]![1]!.action));

    expect(useDraft.getState().quotes.reit).toBe(filled(11.14, 1000));
    expect(result.current.chipFor(linked)).toEqual({ chip: 'stale', at: MORNING });
  });

  it('dismisses the failure toast once a later read lands, and not before', async () => {
    const dismiss = vi.spyOn(toast, 'dismiss');
    const { result } = await failedPress();
    const release = hold();

    act(() => result.current.fetchQuotes());
    await flush();
    expect(dismiss, 'the offer left before the read answered').not.toHaveBeenCalledWith(
      'fetch-failed',
    );
    release();

    await waitFor(() => expect(useDraft.getState().quotes.reit).toBe(filled(11.14)));
    expect(dismiss).toHaveBeenCalledWith('fetch-failed');
  });

  it('dismisses the failure toast when the screen goes', async () => {
    const dismiss = vi.spyOn(toast, 'dismiss');
    const { unmount } = await mount();
    expect(dismiss).not.toHaveBeenCalledWith('fetch-failed');

    unmount();

    expect(dismiss).toHaveBeenCalledWith('fetch-failed');
  });

  it('does nothing from the held answer once the screen has gone', async () => {
    const { unmount, failure } = await failedPress();
    unmount();

    act(() => pressAction(failure.mock.calls[0]![1]!.action));

    expect(useDraft.getState().quotes.reit).toBeUndefined();
  });

  it('raises no failure toast for a read that fails after the screen went', async () => {
    const failure = vi.spyOn(toast, 'error');
    const { result, unmount } = await mount();
    const release = hold();

    act(() => result.current.fetchQuotes());
    await waitFor(() => expect(queryClient.isFetching()).toBe(1));
    unmount();
    release('offline');
    await flush();
    await flush();

    expect(failure).not.toHaveBeenCalled();
  });

  it('fills nothing from a read that lands after the screen has gone', async () => {
    const { result, unmount } = await mount();
    const release = hold();

    act(() => result.current.fetchQuotes());
    await waitFor(() => expect(queryClient.isFetching()).toBe(1));
    unmount();
    release();
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    await flush();

    expect(useDraft.getState().quotes.reit).toBeUndefined();
  });
});

describe('review round 1', () => {
  // A write or the day rolling over invalidates the view's key, whose refetch cancels the press's
  // own read silently: the press waits for that one, never re-applying the answer it held.
  it("fills from the answer a write's refetch brings, not the one held before the press", async () => {
    const { result } = await mount();
    const release = hold();
    act(() => result.current.fetchQuotes());
    await waitFor(() => expect(queryClient.isFetching()).toBe(1));
    api.quotes = archive([sell(11.2)]);

    await act(async () => void queryClient.invalidateQueries({ queryKey: ['view'] }));
    await flush();
    expect(useDraft.getState().quotes.reit, 'the held answer was applied').toBeUndefined();
    release();

    await waitFor(() => expect(useDraft.getState().quotes.reit).toBe(filled(11.2)));
  });

  // The screen is the view's day; an answer for another (the two reads straddling midnight)
  // would store that day's price as this one's.
  it("fills nothing from an answer for a day other than the screen's", async () => {
    const { result } = await mount([linked], ANOTHER_DAY);

    act(() => result.current.fetchQuotes());
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    await flush();

    expect(reads().length).toBeGreaterThan(1);
    expect(useDraft.getState().quotes.reit).toBeUndefined();
  });

  it('labels the failure offer with the day its values were observed', async () => {
    api.quotes = archive([], [{ ref: 'inzhur-reit', asOf: '2026-11-28', price: 11 }]);
    const failure = vi.spyOn(toast, 'error');
    const { result } = await mount();
    gate = 'offline';

    act(() => result.current.fetchQuotes());
    await waitFor(() => expect(failure).toHaveBeenCalledTimes(1));

    const action = failure.mock.calls[0]![1]!.action as { label: string };
    expect(action.label).toContain('28.11');
  });

  it('names a ref valued only from an earlier day whose count nobody knows', async () => {
    const uncounted: Asset = { ...linked, inzhur: { kind: 'fund', ref: 'inzhur-reit' } };
    api.rows.assets = [uncounted];
    api.quotes = archive([], [{ ref: 'inzhur-reit', asOf: '2026-11-28', price: 11 }]);
    const info = vi.spyOn(toast, 'info');
    const { result, ledger, rerender } = await mount([uncounted]);
    ledger.units = {};
    rerender();

    await press(result.current.fetchQuotes);

    expect(info).toHaveBeenCalledWith(expect.stringContaining(uncounted.name), {
      id: 'no-units-recorded',
    });
  });
});
