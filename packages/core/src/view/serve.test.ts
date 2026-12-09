import { describe, expect, it, vi } from 'vitest';

import { addDays } from '../dates';
import fixture from '../inzhur/__fixtures__/assets-sample.json';
import { parseAssetsFeed } from '../inzhur/parse';
import { PERIOD_OPTIONS } from '../period';
import { buildSeedSnapshots, SEED_ASSETS, SEED_TRANSACTIONS } from '../seed';
import type { Asset, Transaction } from '../types';
import { rebuildSnapshots, snapshotsOfPrices, type PriceRow, type PriceRows } from '../valuation';
import { derivedYtmPct } from './attributes';
import { buildBalanceRow, paginateSnapshots } from './balances';
import { buildView, ledgerAsOf } from './build';
import {
  ARCHIVE_LOOKBACK_DAYS,
  archiveSpan,
  balancesBody,
  dayBody,
  dayQuotes,
  deleteCounts,
  servedPrices,
  seriesBody,
  servedInput,
  viewBody,
  quotesBody,
  type ArchiveQuotes,
  type ArchiveRow,
  type ServedRows,
} from './serve';
import {
  asPriceRows,
  LONG_ROWS,
  PUBLISHED_DATES,
  PUBLISHED_INPUT,
  TEST_LEDGERS,
} from './test-ledgers';
import { windowView } from './window';
import { cumulativeYieldSeriesIn } from './yield';

// Watched, not replaced: some tests read the input a composer was handed, the rest its real output.
vi.mock('./build', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./build')>();
  return { ...actual, buildView: vi.fn(actual.buildView) };
});
vi.mock('./yield', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./yield')>();
  return { ...actual, cumulativeYieldSeriesIn: vi.fn(actual.cumulativeYieldSeriesIn) };
});
vi.mock('./balances', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./balances')>();
  return { ...actual, buildBalanceRow: vi.fn(actual.buildBalanceRow) };
});

const TODAY = '2026-07-28';
const FX = { rate: 41.4983, date: TODAY };

const fund = (id: string, ref: string, createdAt = '2026-09-01T10:00:00'): Asset => ({
  id,
  name: `Fund ${id}`,
  code: 'FU',
  colorKey: 'c1',
  yieldType: 'capitalization',
  expectedPct: 10,
  targetPct: 50,
  payoutSchedule: 'none',
  firstPurchase: '2026-09-10',
  createdAt,
  inzhur: { kind: 'fund', ref },
});
const deposit = (id: string, date: string, amount: number): Transaction => ({
  id,
  date,
  type: 'deposit',
  assetId: '',
  amount,
});
const buy = (id: string, assetId: string, date: string, amount: number, quantity: number) =>
  ({ id, date, type: 'buy', assetId, amount, quantity }) as const satisfies Transaction;
/** The user's rows with nothing from the archive beside them. */
const userOnly = (user: readonly PriceRow[]): PriceRows => ({ user: [...user], archive: [] });
const observed = (ref: string, asOf: string, price: number): ArchiveRow => ({ ref, asOf, price });

// Written out rather than borrowed from `serve.ts`: the order the SPA's repository reads in.
const byDateThenId = (a: Transaction, b: Transaction) =>
  a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

describe('archiveSpan — the archive rows a ledger needs', () => {
  it('reads nothing for a ledger that links no asset', () => {
    expect(archiveSpan(SEED_ASSETS, SEED_TRANSACTIONS, TODAY)).toBeUndefined();
  });

  it('names each linked ref once, folded, from a week before the first row up to today', () => {
    const assets = [fund('a', 'Inzhur-REIT'), fund('b', 'inzhur-reit'), fund('c', 'UA4000238976')];
    const txs = [deposit('d1', '2026-09-12', 100), deposit('d0', '2026-09-10', 100)];
    expect(archiveSpan(assets, txs, '2026-10-06')).toEqual({
      refs: ['inzhur-reit', 'ua4000238976'],
      from: '2026-09-03',
      to: '2026-10-06',
    });
  });

  // The archive's longest gap between two sell observations of one ref is a day; the lookback only
  // bounds the window, wider than any gap, so a held day still finds the price before it.
  it('looks back a week', () => {
    expect(ARCHIVE_LOOKBACK_DAYS).toBe(7);
  });

  // Rows ahead: nothing is held on or before today, and the archive read refuses a span that
  // ends before it starts.
  it('reads nothing while every row is dated after today', () => {
    expect(
      archiveSpan([fund('a', 'inzhur-reit')], [deposit('d1', '2026-10-07', 100)], '2026-10-06'),
    ).toBeUndefined();
  });

  it('starts from the first row on or before today, whatever is dated after', () => {
    const txs = [deposit('d2', '2026-10-09', 100), deposit('d1', '2026-10-01', 100)];
    expect(archiveSpan([fund('a', 'inzhur-reit')], txs, '2026-10-06')?.from).toBe(
      addDays('2026-10-01', -ARCHIVE_LOOKBACK_DAYS),
    );
  });
});

describe('viewBody — what GET /view answers, from rows', () => {
  const seedPrices = asPriceRows(buildSeedSnapshots(), SEED_TRANSACTIONS)!;

  it('is buildView over the rebuilt series, with the rate beside it', () => {
    const transactions = [...SEED_TRANSACTIONS].sort(byDateThenId);
    const user = [...seedPrices].sort(
      (a, b) =>
        SEED_ASSETS.findIndex((x) => x.id === a.assetId) -
          SEED_ASSETS.findIndex((x) => x.id === b.assetId) || a.asOf.localeCompare(b.asOf),
    );
    const snapshots = rebuildSnapshots(SEED_ASSETS, transactions, { user, archive: [] }, TODAY);
    const { view, fx } = viewBody({
      assets: SEED_ASSETS,
      transactions,
      userPrices: user,
      paymentDates: [],
      archiveRows: [],
      today: TODAY,
      fx: FX,
    });
    expect({ view, fx }).toEqual({
      view: buildView({ assets: SEED_ASSETS, transactions, snapshots, today: TODAY }),
      fx: FX,
    });
  });

  // One resolution of the sources: the series is rebuilt over the rows the day's baseline reads.
  it('rebuilds the series over servedPrices, the archive’s refs resolved to assets', () => {
    const rows = {
      assets: [...SEED_ASSETS, fund('f', 'inzhur-reit', '2026-07-01T10:00:00')],
      transactions: [...SEED_TRANSACTIONS, buy('b9', 'f', '2026-07-02', 1000, 100)],
      userPrices: seedPrices,
      archiveRows: [
        observed('INZHUR-REIT', '2026-07-02', 10),
        observed('inzhur-reit', '2026-07-10', 10.5),
      ],
      paymentDates: [],
      today: TODAY,
    };
    const prices = servedPrices(rows);
    expect(prices.archive).toEqual([
      { assetId: 'f', asOf: '2026-07-02', price: 10 },
      { assetId: 'f', asOf: '2026-07-10', price: 10.5 },
    ]);
    const served = servedInput(rows);
    expect(served.snapshots).toEqual(
      rebuildSnapshots(served.assets, served.transactions, prices, TODAY),
    );
  });

  it('sends no rate as null, never as an absent key', () => {
    const body = viewBody({
      assets: [],
      transactions: [],
      userPrices: [],
      paymentDates: [],
      archiveRows: [],
      today: TODAY,
      fx: undefined,
    });
    expect(Object.keys(body)).toEqual([
      'view',
      'fx',
      'assets',
      'transactions',
      'today',
      'deleteCounts',
    ]);
    expect(body.fx).toBeNull();
  });

  // The rows come back from the cluster in no promised order, and the composers break ties by
  // input order and sum floats in key order: one tag must name one body.
  it('answers the same body whatever order the rows arrive in', () => {
    const assets = [...SEED_ASSETS, fund('f', 'inzhur-reit', '2026-07-01T10:00:00')];
    const transactions = [
      ...SEED_TRANSACTIONS,
      deposit('d9', '2026-07-02', 1000),
      buy('b9', 'f', '2026-07-02', 1000, 100),
    ];
    const archiveRows = [
      observed('INZHUR-REIT', '2026-07-02', 10),
      observed('inzhur-reit', '2026-07-10', 10.5),
      observed('inzhur-reit', '2026-07-20', 10.25),
    ];
    const body = (order: <T>(rows: T[]) => T[]) =>
      JSON.stringify(
        viewBody({
          assets: order(assets),
          transactions: order(transactions),
          userPrices: order(seedPrices),
          paymentDates: [],
          archiveRows: order(archiveRows),
          today: TODAY,
          fx: FX,
        }),
      );
    const reversed = <T>(rows: T[]) => [...rows].reverse();
    const interleaved = <T>(rows: T[]) => [
      ...rows.filter((_, i) => i % 2 === 1),
      ...rows.filter((_, i) => i % 2 === 0),
    ];
    expect(body(reversed)).toBe(body((rows) => rows));
    expect(body(interleaved)).toBe(body((rows) => rows));
  });

  // The archive's rows likewise: the seed's own prices, every asset linked, read from the archive.
  it('answers the same body whatever order the archive rows arrive in', () => {
    const assets = SEED_ASSETS.map((a) => ({
      ...a,
      inzhur: { kind: 'fund' as const, ref: `ref-${a.id}` },
    }));
    const archiveRows = seedPrices.map((p) => observed(`ref-${p.assetId}`, p.asOf, p.price));
    const body = (rows: ArchiveRow[]) =>
      JSON.stringify(
        viewBody({
          assets,
          transactions: SEED_TRANSACTIONS,
          userPrices: [],
          paymentDates: [],
          archiveRows: rows,
          today: TODAY,
          fx: FX,
        }),
      );
    expect(body([...archiveRows].reverse())).toBe(body(archiveRows));
  });

  // The archive's key admits a ref under two spellings, and the read asks for both: the digest is
  // of the folded rows, so the body must not depend on which arrives first.
  it('answers one body for one ref stored twice on a day, whichever arrives first', () => {
    const assets = [fund('f', 'inzhur-reit')];
    const transactions = [
      deposit('d1', '2026-09-10', 1000),
      buy('b1', 'f', '2026-09-10', 1000, 100),
    ];
    const rows = [
      observed('inzhur-reit', '2026-09-20', 10.35),
      observed('INZHUR-REIT', '2026-09-20', 11.5),
    ];
    const body = (archiveRows: ArchiveRow[]) =>
      JSON.stringify(
        viewBody({
          assets,
          transactions,
          userPrices: [],
          paymentDates: [],
          archiveRows,
          today: '2026-09-30',
          fx: FX,
        }),
      );
    expect(body([...rows].reverse())).toBe(body(rows));
  });

  it('prices a linked asset from the archive, its ref matched in either case', () => {
    const assets = [fund('f', 'ua4000238976')];
    const transactions = [deposit('d1', '2026-09-10', 1000), buy('b1', 'f', '2026-09-10', 1000, 1)];
    const { view } = viewBody({
      assets,
      transactions,
      userPrices: [],
      paymentDates: [],
      archiveRows: [
        observed('UA4000238976', '2026-09-10', 1000),
        observed('UA4000238976', '2026-09-20', 1100),
      ],
      today: '2026-09-30',
      fx: FX,
    });
    expect(view.capital).toEqual(
      buildView({
        assets,
        transactions,
        snapshots: rebuildSnapshots(
          assets,
          transactions,
          {
            user: [],
            archive: [
              { assetId: 'f', asOf: '2026-09-10', price: 1000 },
              { assetId: 'f', asOf: '2026-09-20', price: 1100 },
            ],
          },
          '2026-09-30',
        ),
        today: '2026-09-30',
      }).capital,
    );
    expect(view.balances.chart.length).toBeGreaterThan(0);
  });

  // The span reaches back past the first row because a held day reads the latest observation at or
  // before it: a buy on a day the archive missed is valued from the day before.
  it('values a buy day from an archive row the day before it, which the span reaches', () => {
    const day = '2026-09-10';
    const assets = [fund('f', 'inzhur-reit')];
    const transactions = [deposit('d1', day, 1000), buy('b1', 'f', day, 1000, 100)];
    const before = observed('inzhur-reit', addDays(day, -1), 10);
    const span = archiveSpan(assets, transactions, '2026-09-30')!;
    expect(span.from <= before.asOf && before.asOf <= span.to).toBe(true);
    const { view } = viewBody({
      assets,
      transactions,
      userPrices: [],
      paymentDates: [],
      archiveRows: [before],
      today: '2026-09-30',
      fx: FX,
    });
    expect(view.balances.earliest).toBe(day);
  });

  // `user_price` rows for an asset sharing the archive's ref still win a same-day tie: the rebuild
  // decides precedence, and the body only resolves refs to assets.
  it('hands every asset sharing a ref the archive row, and leaves precedence to the rebuild', () => {
    const assets = [fund('a', 'inzhur-reit'), fund('b', 'INZHUR-REIT', '2026-09-02T10:00:00')];
    const transactions = [
      deposit('d1', '2026-09-10', 2000),
      buy('b1', 'a', '2026-09-10', 1000, 100),
      buy('b2', 'b', '2026-09-10', 1000, 100),
    ];
    const user: PriceRow[] = [{ assetId: 'a', asOf: '2026-09-20', price: 12 }];
    const archive = [
      observed('inzhur-reit', '2026-09-10', 10),
      observed('inzhur-reit', '2026-09-20', 11),
    ];
    const { view } = viewBody({
      assets,
      transactions,
      userPrices: user,
      paymentDates: [],
      archiveRows: archive,
      today: '2026-09-30',
      fx: FX,
    });
    const resolved = (id: string) =>
      archive.map((r) => ({ assetId: id, asOf: r.asOf, price: r.price }));
    expect(view).toEqual(
      buildView({
        assets,
        transactions,
        snapshots: rebuildSnapshots(
          assets,
          transactions,
          { user, archive: [...resolved('a'), ...resolved('b')] },
          '2026-09-30',
        ),
        today: '2026-09-30',
      }),
    );
  });

  it('hands the build a bond’s dates under each asset linked to it in any case, a fund none', () => {
    const bond = (id: string, ref: string, createdAt?: string): Asset => ({
      ...fund(id, ref, createdAt),
      yieldType: 'fixed_coupon',
      payoutSchedule: 'semiannual',
      inzhur: { kind: 'bond', ref },
    });
    const unlinked = SEED_ASSETS.find((a) => a.id === 'ovdp8976')!;
    expect(unlinked.inzhur).toBeUndefined();
    const dates = ['2026-09-23', '2027-03-24'];
    const schedule = dates.map((date) => ({ date, amount: 78.4 }));
    vi.mocked(buildView).mockClear();
    viewBody({
      assets: [
        bond('a', 'UA4000238976'),
        bond('b', 'ua4000238976', '2026-09-02T10:00:00'),
        fund('f', 'inzhur-reit'),
        unlinked,
      ],
      transactions: [],
      userPrices: [],
      paymentDates: [
        { ref: 'UA4000238976', dates, schedule },
        {
          ref: 'inzhur-reit',
          dates: ['2026-10-01'],
          schedule: [{ date: '2026-10-01', amount: 1 }],
        },
        {
          ref: 'UA4000999999',
          dates: ['2026-10-01'],
          schedule: [{ date: '2026-10-01', amount: 1 }],
        },
      ],
      archiveRows: [],
      today: TODAY,
      fx: FX,
    });
    expect(vi.mocked(buildView).mock.calls[0][0].paymentDates).toEqual(
      new Map([
        ['a', dates],
        ['b', dates],
      ]),
    );
    expect(vi.mocked(buildView).mock.calls[0][0].schedules).toEqual(
      new Map([
        ['a', schedule],
        ['b', schedule],
      ]),
    );
  });

  it('dates the next payout of a linked bond on the date its terms publish', () => {
    const { view } = viewBody({
      assets: PUBLISHED_INPUT.assets,
      transactions: PUBLISHED_INPUT.transactions,
      userPrices: [],
      paymentDates: [
        {
          ref: 'ua0000000340',
          dates: PUBLISHED_DATES,
          schedule: PUBLISHED_DATES.map((date) => ({ date, amount: 500 })),
        },
      ],
      archiveRows: [],
      today: TODAY,
      fx: FX,
    });
    expect(view.payouts.nextPayouts.map((r) => r.date)).toEqual(['2026-09-30']);
  });

  it('serves a linked bond’s YTM at purchase, solved against the schedule its terms carry', () => {
    const linked = TEST_LEDGERS.find((l) => l.name === 'linked')!.input;
    const bond = linked.assets[0];
    const schedule = parseAssetsFeed(fixture).entries.find(
      (e) => e.ref === 'UA4000238976',
    )!.paymentSchedule;
    const { view } = viewBody({
      assets: linked.assets,
      transactions: linked.transactions,
      userPrices: [],
      paymentDates: [
        { ref: 'UA4000238976', dates: [...new Set(schedule.map((p) => p.date))], schedule },
      ],
      archiveRows: [],
      today: '2026-08-20',
      fx: FX,
    });
    const [card] = view.attributes.cards;
    expect(card.kind === 'bond' && card.ytm).toBe(
      derivedYtmPct(bond, linked.transactions, schedule),
    );
    expect(card.kind === 'bond' && card.ytm).toBeDefined();
  });
});

const sell = (id: string, assetId: string, date: string, amount: number, quantity: number) =>
  ({ id, date, type: 'sell', assetId, amount, quantity }) as const satisfies Transaction;

describe('seriesBody — what GET /view/series answers', () => {
  const rows = { ...LONG_ROWS, archiveRows: [], paymentDates: [], today: TODAY };

  it.each(PERIOD_OPTIONS)('%s: the curve over that period’s own window', (period) => {
    const input = ledgerAsOf(servedInput(rows));
    const w = windowView({ ...input, period });
    expect(w).toBeDefined();
    expect(seriesBody(rows, period)).toEqual({
      period,
      series: cumulativeYieldSeriesIn(input.snapshots, input.transactions, input.assets, w),
    });
  });

  // With each period's curve its own, a body served under another's name cannot pass the test above.
  it('draws six different curves for the six periods', () => {
    const curves = PERIOD_OPTIONS.map((p) => JSON.stringify(seriesBody(rows, p).series));
    expect(new Set(curves).size).toBe(PERIOD_OPTIONS.length);
  });

  // *Derived figures and the seed*: the ledger is cut before the composers run, as `buildView`
  // and the Yield screen's hook cut it, so no composer can miss the cut.
  it('hands the curve no row dated after the caller’s day', () => {
    const ahead = {
      ...rows,
      transactions: [...rows.transactions, sell('s1', 'long', '2026-07-29', 1, 1)],
    };
    vi.mocked(cumulativeYieldSeriesIn).mockClear();
    seriesBody(ahead, '1m');
    const [, transactions] = vi.mocked(cumulativeYieldSeriesIn).mock.calls[0];
    expect(transactions.map((t) => t.id).sort()).toEqual(['b1', 'd1']);
  });
});

describe('balancesBody — what GET /view/balances answers', () => {
  // Stored order, id order and creation order all differ, so cells read in any other order than
  // the one the body names land on the wrong asset.
  const zeta = fund('zeta', 'ref-z', '2026-09-01T10:00:00');
  const alpha = fund('alpha', 'ref-a', '2026-09-02T10:00:00');
  const PRICES: Record<string, [string, number][]> = {
    zeta: [
      ['2026-09-10', 10],
      ['2026-09-20', 11],
    ],
    alpha: [
      ['2026-09-10', 20],
      ['2026-09-20', 23],
    ],
  };
  const rows = {
    assets: [alpha, zeta],
    transactions: [
      deposit('d1', '2026-09-10', 3000),
      buy('b1', 'zeta', '2026-09-10', 1000, 100),
      buy('b2', 'alpha', '2026-09-10', 2000, 100),
    ],
    userPrices: Object.entries(PRICES).flatMap(([assetId, list]) =>
      list.map(([asOf, price]) => ({ assetId, asOf, price })),
    ),
    archiveRows: [],
    paymentDates: [],
    today: '2026-09-30',
  };
  const priceOn = (assetId: string, date: string) =>
    PRICES[assetId].filter(([asOf]) => asOf <= date).at(-1)![1];

  it('is the page of rebuilt rows, each built as the Balances screen builds one', () => {
    const { assets, transactions, snapshots } = ledgerAsOf(servedInput(rows));
    const page = paginateSnapshots(snapshots, 0);
    expect(balancesBody(rows, 0)).toEqual({
      assets: assets.map((a) => a.id),
      rows: page.rows.map((s) => buildBalanceRow(s, assets, transactions)),
      page: 0,
      total: page.total,
      next: page.next,
    });
  });

  it('pairs every cell with the asset the body names at its place', () => {
    const body = balancesBody(rows, 0);
    expect([...body.assets].sort()).toEqual(['alpha', 'zeta']);
    expect(body.rows.length).toBeGreaterThan(1);
    for (const row of body.rows) {
      row.cells.forEach((cell, i) => {
        const id = body.assets[i];
        expect([row.date, id, cell]).toEqual([
          row.date,
          id,
          { status: 'value', amount: 100 * priceOn(id, row.date) },
        ]);
      });
    }
  });

  it('answers a page past the last with no rows and no next', () => {
    const { total } = balancesBody(rows, 0);
    expect(balancesBody(rows, 999)).toEqual({
      assets: ['zeta', 'alpha'],
      rows: [],
      page: 999,
      total,
      next: null,
    });
  });

  // The owner's ruling on #189: on the rebuilt series a position held none of has no quote, so a
  // price stored on a day a later-entered sale emptied it reads «—», unmarked.
  it('shows a position the ledger holds none of as none, though a price is stored that day', () => {
    const sold = {
      ...rows,
      transactions: [...rows.transactions, sell('s1', 'zeta', '2026-09-15', 1050, 100)],
    };
    const body = balancesBody(sold, 0);
    const day = body.rows.find((r) => r.date === '2026-09-20')!;
    expect(day.cells[body.assets.indexOf('zeta')]).toEqual({ status: 'none' });
    expect(day.cells[body.assets.indexOf('alpha')]).toEqual({ status: 'value', amount: 2300 });
  });

  it('hands each row no row dated after the caller’s day', () => {
    const ahead = {
      ...rows,
      transactions: [...rows.transactions, deposit('d9', '2026-10-01', 500)],
    };
    vi.mocked(buildBalanceRow).mockClear();
    balancesBody(ahead, 0);
    expect(vi.mocked(buildBalanceRow).mock.calls.length).toBeGreaterThan(0);
    for (const [, , transactions] of vi.mocked(buildBalanceRow).mock.calls) {
      expect(transactions.map((t) => t.id).sort()).toEqual(['b1', 'b2', 'd1']);
    }
  });
});

// One fund held since 10.09, the user pricing it twice, and a deposit today that makes today a grid
// day the rebuilt series values by carrying the last price forward.
const FACT_DAY = '2026-09-30';
const factAssets = [fund('f', 'inzhur-reit')];
const factTransactions = [
  deposit('d1', '2026-09-10', 1000),
  buy('b1', 'f', '2026-09-10', 1000, 100),
  deposit('d2', FACT_DAY, 50),
];
const factPrices: PriceRow[] = [
  { assetId: 'f', asOf: '2026-09-10', price: 10, observedAt: '2026-09-10T08:00:00' },
  { assetId: 'f', asOf: '2026-09-20', price: 11, observedAt: '2026-09-20T09:30:00' },
];
const factRows = {
  assets: factAssets,
  transactions: factTransactions,
  userPrices: factPrices,
  archiveRows: [] as ArchiveRow[],
  paymentDates: [],
  today: FACT_DAY,
};

describe('viewBody — the rows the editors read', () => {
  const ahead = [
    ...factTransactions,
    deposit('d9', '2026-10-05', 500),
    buy('b9', 'f', '2026-10-06', 500, 40),
  ];

  it('carries every asset and every transaction, rows dated after the day included', () => {
    const rows = {
      ...factRows,
      assets: [fund('g', 'ref-g', '2026-09-02T10:00:00'), ...factAssets],
    };
    const body = viewBody({ ...rows, transactions: [...ahead].reverse(), fx: FX });
    expect(body.transactions.map((t) => t.id)).toEqual(['b1', 'd1', 'd2', 'd9', 'b9']);
    expect(body.assets.map((a) => a.id)).toEqual(['f', 'g']);
    expect(body.transactions).toEqual(servedInput({ ...rows, transactions: ahead }).transactions);
    expect(body.assets).toEqual(servedInput(rows).assets);
  });

  it('carries the day’s facts for the caller’s day', () => {
    const body = viewBody({
      ...factRows,
      userPrices: [...factPrices, { assetId: 'f', asOf: FACT_DAY, price: 10.45678 }],
      fx: FX,
    });
    expect(body.today).toEqual({
      date: FACT_DAY,
      quotes: { f: 1045.68 },
      previous: { f: { value: 1100, date: '2026-09-20' } },
      savedAt: '2026-09-20T09:30:00',
    });
  });

  // Today is a grid day, so the rebuild values the fund on it: from the user's last price, carried,
  // and from the archive's. Neither is a quote the user recorded.
  it('reports no quote a carried grid day or an archive price gives', () => {
    const carried = viewBody({ ...factRows, fx: FX });
    expect(servedInput(factRows).snapshots.find((s) => s.date === FACT_DAY)?.quotes.f).toBe(1100);
    expect(carried.today.quotes).toEqual({});

    const priced = { ...factRows, archiveRows: [observed('inzhur-reit', FACT_DAY, 12)] };
    expect(servedInput(priced).snapshots.find((s) => s.date === FACT_DAY)?.quotes.f).toBe(1200);
    const body = viewBody({ ...priced, fx: FX });
    expect(body.today.quotes).toEqual({});
    expect(body.today.previous).toEqual({ f: { value: 1100, date: '2026-09-20' } });
  });

  // Both sources, as the capital reads them: the newer wins, the user's on a same-day tie.
  it('takes the archive’s price for the baseline where it is the latest before the day', () => {
    const priced = { ...factRows, archiveRows: [observed('inzhur-reit', '2026-09-25', 12)] };
    expect(viewBody({ ...priced, fx: FX }).today.previous).toEqual({
      f: { value: 1200, date: '2026-09-25' },
    });
    const tied = { ...factRows, archiveRows: [observed('inzhur-reit', '2026-09-20', 12)] };
    expect(viewBody({ ...tied, fx: FX }).today.previous).toEqual({
      f: { value: 1100, date: '2026-09-20' },
    });
  });

  it('counts what deleting each asset removes', () => {
    const body = viewBody({ ...factRows, transactions: ahead, fx: FX });
    expect(body.deleteCounts).toEqual({ f: { transactions: 2, quoteDays: 2 } });
  });
});

describe('dayQuotes — what the user recorded on a day, and each position’s value before it', () => {
  const txs = [
    deposit('d1', '2026-09-10', 3000),
    buy('b1', 'f', '2026-09-10', 1000, 100),
    buy('b2', 'g', '2026-09-10', 2000, 50),
    sell('s1', 'f', '2026-09-25', 1100, 100),
  ];
  const prices: PriceRow[] = [
    { assetId: 'g', asOf: '2026-09-10', price: 40 },
    { assetId: 'f', asOf: '2026-09-10', price: 10 },
    { assetId: 'f', asOf: '2026-09-20', price: 11 },
    { assetId: 'g', asOf: '2026-09-20', price: 41 },
    // Held none of f since the 25th: a price for a position that is gone is no quote.
    { assetId: 'f', asOf: '2026-09-27', price: 12, observedAt: '2026-09-27T11:00:00' },
  ];

  it('prices a recorded day as the stored snapshot is, in kopecks', () => {
    const held = [txs[0], txs[1]];
    const rows: PriceRow[] = [{ assetId: 'f', asOf: '2026-09-10', price: 10.45678 }];
    const day = dayQuotes(held, userOnly(rows), '2026-09-10');
    expect(day.quotes).toEqual({ f: 1045.68 });
    expect(day.quotes).toEqual(snapshotsOfPrices(held, rows)[0].quotes);
  });

  it('names each asset’s latest recorded quote strictly before the day, with its date', () => {
    expect(dayQuotes(txs, userOnly(prices), '2026-09-20').previous).toEqual({
      f: { value: 1000, date: '2026-09-10' },
      g: { value: 2000, date: '2026-09-10' },
    });
    expect(dayQuotes(txs, userOnly(prices), '2026-09-21').previous).toEqual({
      f: { value: 1100, date: '2026-09-20' },
      g: { value: 2050, date: '2026-09-20' },
    });
    // Nothing is stored on the 21st, and the 20th's quotes are not carried onto it.
    expect(dayQuotes(txs, userOnly(prices), '2026-09-21').quotes).toEqual({});
  });

  it('leaves a position held none of on the day out of the baselines, and its price out of the quotes', () => {
    const day = dayQuotes(txs, userOnly(prices), '2026-09-30');
    expect(day.quotes).toEqual({});
    expect(day.previous).toEqual({ g: { value: 2050, date: '2026-09-20' } });
    expect(dayQuotes(txs, userOnly(prices), '2026-09-27').quotes).toEqual({});
  });

  // The baseline is the day's position at the latest price before it, as the capital carries the
  // day (`rebuildSnapshots`): a trade since that price is no change.
  it('values the units held on the day, not the units the price was recorded at', () => {
    const topped = [...txs, buy('b3', 'g', '2026-09-22', 2050, 50)];
    expect(dayQuotes(topped, userOnly(prices), '2026-09-23').previous.g).toEqual({
      value: 4100,
      date: '2026-09-20',
    });
    const assets = [fund('f', 'inzhur-reit'), fund('g', 'ref-g')];
    const series = rebuildSnapshots(assets, topped, { user: prices, archive: [] }, '2026-09-23');
    expect(series.at(-1)?.quotes.g).toBe(4100);
  });

  it('prices a position bought back off a row recorded while the ledger held none of it', () => {
    const rebought = [...txs, buy('b4', 'f', '2026-09-28', 130, 10)];
    expect(dayQuotes(rebought, userOnly(prices), '2026-09-29').previous.f).toEqual({
      value: 120,
      date: '2026-09-27',
    });
  });

  it('has no baseline for units the ledger cannot count', () => {
    const uncounted: Transaction[] = [
      ...txs,
      { id: 'b5', date: '2026-09-10', type: 'buy', assetId: 'h', amount: 500 },
    ];
    const priced = [...prices, { assetId: 'h', asOf: '2026-09-12', price: 5 }];
    expect(dayQuotes(uncounted, userOnly(priced), '2026-09-20').previous.h).toBeUndefined();
  });

  it('names the latest witness time of any price, whatever the day asked for', () => {
    expect(dayQuotes(txs, userOnly(prices), '2026-09-10').savedAt).toBe('2026-09-27T11:00:00');
    expect(dayQuotes(txs, userOnly(prices), '2026-09-30').savedAt).toBe('2026-09-27T11:00:00');
  });

  it('names none where no price has a witness time', () => {
    const bare = prices.map(({ assetId, asOf, price }) => ({ assetId, asOf, price }));
    expect(dayQuotes(txs, userOnly(bare), '2026-09-30').savedAt).toBeNull();
  });

  it('answers a day before the first row, and a ledger with no row, without a quote', () => {
    expect(dayQuotes(txs, userOnly(prices), '2026-01-01')).toEqual({
      date: '2026-01-01',
      quotes: {},
      previous: {},
      savedAt: '2026-09-27T11:00:00',
    });
    expect(dayQuotes([], userOnly([]), '2026-09-30')).toEqual({
      date: '2026-09-30',
      quotes: {},
      previous: {},
      savedAt: null,
    });
  });

  it('answers one body whatever order the rows arrive in', () => {
    const answer = (t: Transaction[], p: PriceRow[]) =>
      JSON.stringify(dayQuotes(t, userOnly(p), '2026-09-21'));
    expect(answer([...txs].reverse(), [...prices].reverse())).toBe(answer(txs, prices));
  });
});

describe('dayBody — what GET /view/day answers', () => {
  const rows = {
    ...factRows,
    userPrices: [...factPrices, { assetId: 'f', asOf: '2026-10-05', price: 12 }],
  };

  // One function composes the caller's day for /view and any day for this read: they cannot
  // answer one day apart.
  it('is the facts /view carries for the caller’s day, when that is the day asked for', () => {
    const withToday = {
      ...rows,
      userPrices: [...rows.userPrices, { assetId: 'f', asOf: FACT_DAY, price: 10.45678 }],
    };
    expect(dayBody(withToday, FACT_DAY)).toEqual(viewBody({ ...withToday, fx: FX }).today);
  });

  it('answers a past day by the user’s rows: its quotes, and the last recorded before it', () => {
    expect(dayBody(rows, '2026-09-20')).toEqual({
      date: '2026-09-20',
      quotes: { f: 1100 },
      previous: { f: { value: 1000, date: '2026-09-10' } },
      savedAt: '2026-09-20T09:30:00',
    });
  });

  // 2026-09-25 is a grid day once the archive prices the fund on it, and the user recorded nothing.
  it('reports no quote a carried grid day or an archive price gives', () => {
    const priced = { ...rows, archiveRows: [observed('inzhur-reit', '2026-09-25', 12)] };
    expect(servedInput(priced).snapshots.find((s) => s.date === '2026-09-25')?.quotes.f).toBe(1200);
    expect(dayBody(priced, '2026-09-25')).toEqual({
      date: '2026-09-25',
      quotes: {},
      previous: { f: { value: 1100, date: '2026-09-20' } },
      savedAt: '2026-09-20T09:30:00',
    });
  });

  it('gives an asset the user never quoted the archive’s baseline', () => {
    const linked = {
      ...rows,
      assets: [...factAssets, fund('g', 'ref-g')],
      transactions: [...factTransactions, buy('b2', 'g', '2026-09-12', 500, 10)],
      archiveRows: [observed('ref-g', '2026-09-24', 55)],
    };
    expect(dayBody(linked, '2026-09-26').previous.g).toEqual({ value: 550, date: '2026-09-24' });
  });

  // A form reads every row, and so does this: the day the figures are cut at bounds nothing here.
  it('is not cut at the rows’ day: a later day is asked for as any other', () => {
    const answer = (today: string, date: string) => dayBody({ ...rows, today }, date);
    expect(answer(FACT_DAY, '2026-10-05').quotes).toEqual({ f: 1200 });
    expect(answer(FACT_DAY, '2026-10-06').previous).toEqual({
      f: { value: 1200, date: '2026-10-05' },
    });
    expect(answer('2020-01-01', '2026-10-06')).toEqual(answer(FACT_DAY, '2026-10-06'));
  });
});

describe('deleteCounts — what deleting each asset removes', () => {
  const assets = [fund('f', 'inzhur-reit'), fund('g', 'ref-g'), fund('h', 'ref-h')];
  const txs = [
    deposit('d1', '2026-09-10', 3000),
    buy('b1', 'f', '2026-09-10', 1000, 100),
    buy('b2', 'f', '2026-09-12', 500, 50),
    buy('b3', 'g', '2026-09-10', 2000, 50),
  ];

  it('counts an asset’s transactions and every day it has a stored price', () => {
    const prices: PriceRow[] = [
      // Before f is held: a day the position holds none is a stored price all the same.
      { assetId: 'f', asOf: '2026-09-01', price: 9 },
      { assetId: 'f', asOf: '2026-09-10', price: 10 },
      { assetId: 'f', asOf: '2026-09-20', price: 11 },
      { assetId: 'g', asOf: '2026-09-20', price: 41 },
      // Naming no asset, it is counted under none.
      { assetId: 'gone', asOf: '2026-09-20', price: 1 },
    ];
    expect(deleteCounts(assets, txs, prices)).toEqual({
      f: { transactions: 2, quoteDays: 3 },
      g: { transactions: 1, quoteDays: 1 },
      h: { transactions: 0, quoteDays: 0 },
    });
  });
});

describe('quotesBody — what GET /view/quotes answers', () => {
  const DAY = '2026-12-02';
  const BOND = 'UA4000238976';
  const bond = (id: string, ref: string): Asset => ({
    ...fund(id, ref),
    inzhur: { kind: 'bond', ref },
  });
  const SCHEDULE = [
    { date: '2027-03-24', amount: 78.4 },
    { date: '2027-09-22', amount: 1078.4 },
  ];
  const row = (
    ref: string,
    basis: string,
    price: number,
    over: Partial<ArchiveQuotes['today'][number]> = {},
  ): ArchiveQuotes['today'][number] => ({
    ref,
    basis,
    price,
    returnRateBuy: 14.5,
    returnRateSell: 14.5,
    status: 'active',
    observedAt: '2026-12-02T08:00:00.000Z',
    ...over,
  });
  const NONE: ArchiveQuotes = { today: [], terms: [], earlier: [] };
  const served = (assets: Asset[], quotes: ArchiveQuotes = NONE): ServedRows => ({
    assets,
    transactions: [],
    userPrices: [],
    archiveRows: [],
    paymentDates: [],
    today: DAY,
    quotes,
  });

  it('answers a linked bond in the feed’s shape, with its terms and when it was observed', () => {
    const body = quotesBody(
      served([bond('b', BOND)], {
        today: [row(BOND, 'sell', 1032.46), row(BOND, 'buy', 1032.46)],
        terms: [{ ref: BOND, maturity: '2027-09-22', paymentSchedule: SCHEDULE }],
        earlier: [],
      }),
    );
    expect(body).toEqual({
      date: DAY,
      entries: [
        {
          kind: 'bond',
          ref: BOND,
          sellUAH: 1032.46,
          buyUAH: 1032.46,
          maturity: '2027-09-22',
          paymentSchedule: SCHEDULE,
          returnRates: { buy: 14.5, sell: 14.5 },
          status: 'active',
          observedAt: '2026-12-02T08:00:00.000Z',
        },
      ],
      earlier: [],
    });
  });

  it('answers a linked fund with every basis it was served, no terms, and no absent field', () => {
    const body = quotesBody(
      served([fund('f', 'inzhur-reit')], {
        today: [
          row('inzhur-reit', 'nav', 11.2, {
            returnRateBuy: null,
            returnRateSell: null,
            status: null,
          }),
          row('inzhur-reit', 'sell', 11.03, {
            returnRateBuy: null,
            returnRateSell: null,
            status: null,
          }),
        ],
        terms: [],
        earlier: [],
      }),
    );
    expect(body.entries).toEqual([
      {
        kind: 'fund',
        ref: 'inzhur-reit',
        sellUAH: 11.03,
        navUAH: 11.2,
        paymentSchedule: [],
        observedAt: '2026-12-02T08:00:00.000Z',
      },
    ]);
  });

  it('answers a ref with no sell today by its latest earlier sell and that day, and no entry', () => {
    const body = quotesBody(
      served([fund('f', 'inzhur-reit')], {
        today: [],
        terms: [],
        earlier: [{ ref: 'inzhur-reit', asOf: '2026-12-01', price: 11.01 }],
      }),
    );
    expect(body).toEqual({
      date: DAY,
      entries: [],
      earlier: [{ kind: 'fund', ref: 'inzhur-reit', sellUAH: 11.01, asOf: '2026-12-01' }],
    });
  });

  it('answers a linked asset whatever its transactions, and nothing for an unlinked one', () => {
    const unlinked: Asset = { ...fund('u', 'x'), inzhur: undefined };
    const body = quotesBody(
      served([fund('f', 'inzhur-reit'), unlinked], {
        today: [row('inzhur-reit', 'sell', 11.03)],
        terms: [],
        earlier: [],
      }),
    );
    expect(body.entries.map((e) => e.ref)).toEqual(['inzhur-reit']);
  });

  it('matches a ref in either case, and answers one entry per kind and ref', () => {
    const body = quotesBody(
      served([bond('b', BOND.toLowerCase()), bond('c', BOND), fund('f', 'Inzhur-REIT')], {
        today: [row(BOND, 'sell', 1032.46), row('inzhur-reit', 'sell', 11.03)],
        terms: [],
        earlier: [],
      }),
    );
    expect(body.entries.map((e) => `${e.kind}:${e.ref}`)).toEqual([
      `bond:${BOND}`,
      'fund:inzhur-reit',
    ]);
  });

  it('answers the same body whatever order the rows arrive in', () => {
    const today = [
      row(BOND, 'buy', 1032.4),
      row(BOND, 'sell', 1032.46),
      row('inzhur-reit', 'sell', 11),
    ];
    const assets = [fund('f', 'inzhur-reit'), bond('b', BOND)];
    const quotes = { today, terms: [], earlier: [] };
    expect(
      quotesBody(served([...assets].reverse(), { ...quotes, today: [...today].reverse() })),
    ).toEqual(quotesBody(served(assets, quotes)));
  });

  it('answers nothing for a ledger with no read', () => {
    expect(quotesBody({ ...served([fund('f', 'inzhur-reit')]), quotes: undefined })).toEqual({
      date: DAY,
      entries: [],
      earlier: [],
    });
  });
});
