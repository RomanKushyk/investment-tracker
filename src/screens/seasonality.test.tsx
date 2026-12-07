// @vitest-environment jsdom
// /seasonality's words follow its axis and its coupon card lists its bonds (loading-and-compositions.md
// § Перенесено): the month axis names no day, and «Купонний сезон» gives each bond a row of its own.
// Rendered through the real router over a fake of the user API, as a reader opens it.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, waitFor, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import { buildSeedBackup } from '@quirenote/core/seed';
import { viewBody } from '@quirenote/core/view/serve';
import type { Asset, Transaction } from '@quirenote/core/types';
import { RouterProvider } from '../__fixtures__/router';
import { fakeApi, type FakeApi } from '../__fixtures__/fake-api';
import { REMINDER_STRIP_CAP } from '../components/ui/reminder-labels';
import { uk } from '../i18n/messages';
import { shortLabel } from './daily-quotes/quotes';

const SEED = buildSeedBackup('2026-07-28T12:00:00');
const TODAY = '2026-07-28';
type Rows = { assets: Asset[]; transactions: Transaction[]; prices: typeof SEED.prices };
const seedRows = (): Rows => ({
  assets: SEED.assets as Asset[],
  transactions: SEED.transactions as Transaction[],
  prices: SEED.prices,
});

let api: FakeApi;
vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => api.fetch(input, init));
// The bars are recharts', which jsdom lays out as nothing: the words are what is read here.
vi.mock('../components/charts/SeasonalityBars', () => ({ SeasonalityBars: () => null }));

const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
vi.stubGlobal('__APP_VERSION__', '0.0.0');
vi.stubGlobal('matchMedia', (query: string) => ({
  matches: query.includes('min-width') || query.includes('prefers-reduced-motion: reduce'),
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
const { useSettings } = await import('../state/settings');

afterEach(() => {
  cleanup();
  useSettings.setState(useSettings.getInitialState(), true);
});

async function open(rows: Rows) {
  api = fakeApi(rows, { today: TODAY });
  api.settings = JSON.stringify({ period: 'all' });
  useSettings.setState({ period: 'all' });
  const router = createMemoryRouter(routes, { initialEntries: ['/seasonality'] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await waitFor(() => {
    expect(document.querySelector('main [aria-busy="true"]')).toBeNull();
    expect(document.querySelector('main h1')).not.toBeNull();
    expect(document.querySelector('main [role="radiogroup"]')).not.toBeNull();
  });
}

const main = () => document.querySelector<HTMLElement>('main')!;
const subtitle = () =>
  [...main().querySelectorAll('p')].find((p) => p.className.includes('mb-[22px]'))!.textContent;
/** The chart's footnote, under the bars. */
const footnote = () => main().querySelector('.mt-2.text-small.text-muted')!.textContent;

describe('the subtitle and the footnote follow the axis', () => {
  it('read days on the day axis, and months once the month axis is pressed', async () => {
    await open(seedRows());
    expect(subtitle()).toBe(uk.screen.seasonality.subtitle);
    expect(footnote()).toBe(uk.analytics.prose.seasonalityNote);

    fireEvent.click(
      within(main()).getByRole('radio', { name: uk.analytics.seasonality.axisByMonth }),
    );
    expect(subtitle()).toBe(uk.screen.seasonality.subtitleByMonth);
    expect(footnote()).toBe(uk.analytics.prose.seasonalityNoteByMonth);

    fireEvent.click(
      within(main()).getByRole('radio', { name: uk.analytics.seasonality.axisByDay }),
    );
    expect(subtitle()).toBe(uk.screen.seasonality.subtitle);
    expect(footnote()).toBe(uk.analytics.prose.seasonalityNote);
  });
});

const seasonalityOf = (rows: Rows) =>
  viewBody({
    assets: rows.assets,
    transactions: rows.transactions,
    userPrices: rows.prices,
    archiveRows: [],
    paymentDates: [],
    today: TODAY,
    fx: undefined,
  }).view.periods.all.seasonality;

/** A fresh id in the seed's own uuid range, clear of the numbers the seed uses. */
const uid = (n: number) => `5eed0000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;

/** The seed, with `extra` more bonds cloned from its second fixed-coupon asset: its buys are copied,
 *  its name is neutral, and every id is fresh. */
function withBonds(extra: number): Rows {
  const rows = seedRows();
  const [, template] = rows.assets.filter((a) => a.yieldType === 'fixed_coupon');
  const clones = Array.from({ length: extra }, (_, i) => ({
    ...template,
    id: uid(0x1000 + i),
    name: `Bond UA000000000${i + 1}`,
  }));
  const buys = clones.flatMap((clone, i) =>
    rows.transactions
      .filter((t) => t.assetId === template.id && t.type === 'buy')
      .map((t, j) => ({ ...t, id: uid(0x2000 + i * 16 + j), assetId: clone.id })),
  );
  return {
    ...rows,
    assets: [...rows.assets, ...clones],
    transactions: [...rows.transactions, ...buys],
  };
}

/** The coupon-season card's body: its caps label's sibling. */
function couponCard() {
  const label = [...main().querySelectorAll('div')].find(
    (d) => d.textContent === uk.analytics.seasonality.couponSeason,
  )!;
  return label.nextElementSibling as HTMLElement;
}

const dayWord = (day: number) =>
  uk.analytics.seasonality.dayPart[day <= 10 ? 'early' : day <= 20 ? 'mid' : 'late'];

/** What the card says of a bond that is not the biggest, as one clause's words. */
const otherWords = (o: ReturnType<typeof seasonalityOf>['otherBonds'][number]) =>
  [shortLabel(o.asset), dayWord(o.info!.day), uk.dates.monthIn[o.month! - 1]] as const;

/** The card's headline and the words after it, as the card has always read them. */
function headline(view: ReturnType<typeof seasonalityOf>) {
  const months = view
    .bigBondInfo!.months.map((m) => uk.dates.monthFull[m - 1])
    .join(uk.dates.listAnd);
  return {
    strong: uk.analytics.seasonality.couponMonths(months, view.bigBondInfo!.day),
    rest: uk.analytics.seasonality.couponRest(
      shortLabel(view.bigBond!),
      view.bigBondInfo!.months.length,
    ),
  };
}

describe('«Купонний сезон»', () => {
  it('reads as one sentence beside one other bond, as before', async () => {
    const rows = seedRows();
    const view = seasonalityOf(rows);
    expect(view.otherBonds).toHaveLength(1);
    await open(rows);
    const body = couponCard();
    const { strong, rest } = headline(view);
    expect(body.querySelectorAll('li')).toHaveLength(0);
    expect(body.querySelector('strong')!.textContent).toBe(strong);
    expect(body.textContent).toBe(
      `${strong}${rest}${uk.analytics.seasonality.couponOther(...otherWords(view.otherBonds[0]))}.`,
    );
  });

  it('gives each bond after the first a row of its own, three at most, then «+2 ще»', async () => {
    const rows = withBonds(4);
    const view = seasonalityOf(rows);
    // The seed's two bonds and four clones: one is the headline, five are the others.
    expect(view.otherBonds).toHaveLength(5);
    await open(rows);
    const body = couponCard();
    const { strong, rest } = headline(view);
    expect(body.querySelector('strong')!.textContent).toBe(strong);
    expect(body.textContent!.startsWith(`${strong}${rest}.`)).toBe(true);
    const items = [...body.querySelectorAll('li')];
    expect(items).toHaveLength(REMINDER_STRIP_CAP + 1);
    items.slice(0, REMINDER_STRIP_CAP).forEach((li, i) => {
      expect(li.textContent).toBe(
        uk.analytics.seasonality.couponOtherRow(...otherWords(view.otherBonds[i])),
      );
    });
    const more = items.at(-1)!;
    expect(more.textContent).toBe(uk.analytics.seasonality.moreBonds(2));
    expect(more.textContent).toBe('+2 ще');
    expect(more.className).toContain('text-muted');
  });

  it('lists every bond and no «+N» when the others fit the cap', async () => {
    const rows = withBonds(2);
    const view = seasonalityOf(rows);
    expect(view.otherBonds).toHaveLength(REMINDER_STRIP_CAP);
    await open(rows);
    const items = [...couponCard().querySelectorAll('li')];
    expect(items.map((li) => li.textContent)).toEqual(
      view.otherBonds.map((o) => uk.analytics.seasonality.couponOtherRow(...otherWords(o))),
    );
  });
});
