// `GET /view` over PGlite: the caller's rows and the archive's in one database, each read through
// the module the route uses, so every answer here is one the route really gives.
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';

import type { PGlite } from '@electric-sql/pglite';
import { importParts } from '@quirenote/core/backup/parts';
import { PERIOD_OPTIONS } from '@quirenote/core/period';
import { buildSeedSnapshots, SEED_ASSETS, SEED_TRANSACTIONS } from '@quirenote/core/seed';
import type { Transaction } from '@quirenote/core/types';
import { rebuildSnapshots, type PriceRow } from '@quirenote/core/valuation';
import { buildView, type View } from '@quirenote/core/view/build';
import {
  balancesBody,
  dayQuotes,
  deleteCounts,
  seriesBody,
  type DayQuotes,
  type ViewBody,
} from '@quirenote/core/view/serve';
import { asPriceRows, LONG_ROWS } from '@quirenote/core/view/test-ledgers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { userDb } from './__fixtures__/pglite';
import { insertUser, withUuids, writeLedger, type LedgerRows } from './__fixtures__/user-ledger';
import { deleteAsset } from './asset-delete';
import { handler as capture } from './capture';
import { DEMO_USER_EMAIL, DEMO_USER_ID } from './demo-user';
import { connect } from './dsql';
import type { ApiEvent, ApiResult, EmptyResult } from './http';
import { BEGIN_ROUTE, COMMIT_ROUTE, PART_ROUTE, imports } from './imports';
import { dataTag } from './ledger';
import type { SqlClient } from './migrate';
import { MUTATIONS_ROUTE, mutations } from './mutations';
import type { StoredRate } from './official-rate';
import { proveRouteContract, recorder } from './route-contract';
import {
  BALANCES_ROUTE,
  DAY_ROUTE,
  EXPOSED,
  QUOTES_ROUTE,
  RESPONSES,
  ROUTE,
  SERIES_ROUTE,
  derivationId,
  handler as rawHandler,
  view as viewRoute,
  type ViewDeps,
} from './view';

vi.mock('./dsql', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./dsql')>()),
  connect: vi.fn(),
  connectAsArchiveReader: vi.fn(),
}));

// Watched, not replaced: the build's input is what the route hands core, and nothing in the body
// reads a bond's payment dates yet.
vi.mock('@quirenote/core/view/build', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@quirenote/core/view/build')>();
  return { ...actual, buildView: vi.fn(actual.buildView) };
});

// Neither six nor the length of any page below: a route that cut its own pages would show it.
vi.mock('@quirenote/core/view/balances-page', () => ({ BALANCES_PAGE_SIZE: 5 }));

// A pass-through until a test turns the scheme: a salt in front of the version stands for a deploy
// that builds the write's strong tag another way.
const tagScheme = vi.hoisted(() => ({ salt: '' }));
vi.mock('./ledger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./ledger')>();
  return {
    ...actual,
    dataTag: (userId: string, version: string) => actual.dataTag(userId, tagScheme.salt + version),
  };
});

const { observed, record } = recorder(ROUTE);
const view = async (deps: ViewDeps, event: ApiEvent) => record(event, await viewRoute(deps, event));

const SUB = '9f1e2d3c-0000-4000-8000-0000000000d4';
const EMAIL = 'owner@quirenote.com';
const TWIN = '9f1e2d3c-0000-4000-8000-0000000000e5';
const TWIN_EMAIL = 'twin@quirenote.com';

const TODAY = '2026-07-28';
/** Noon in Kyiv on `TODAY`. */
const NOW = Date.parse(`${TODAY}T09:00:00Z`);
const RATE: StoredRate = { rate: 41.4983, date: TODAY };

// The seed, with energy linked: the archive prices it after the user's last price, so both sources
// reach the body.
const ENERGY_REF = 'inzhur-energy';
const LEDGER: LedgerRows = withUuids({
  assets: SEED_ASSETS.map((a) =>
    a.id === 'energy' ? { ...a, inzhur: { kind: 'fund', ref: ENERGY_REF } } : a,
  ),
  transactions: SEED_TRANSACTIONS,
  userPrices: asPriceRows(buildSeedSnapshots(), SEED_TRANSACTIONS)!,
});
const ENERGY = LEDGER.assets.find((a) => a.inzhur?.ref === ENERGY_REF)!.id;
const BOND = LEDGER.assets[SEED_ASSETS.findIndex((a) => a.id === 'ovdp8976')].id;
const BOND_REF = 'UA4000238976';
const PAYMENT_DATES = ['2026-02-25', '2026-08-26', '2027-02-24'];

/** `BOND`, …8976 in the seed, linked to the provider as a bond. */
async function linkBond() {
  await db.query(`UPDATE asset SET provider_kind = 'bond', provider_ref = $1 WHERE id = $2`, [
    BOND_REF,
    BOND,
  ]);
}
const terms = (asOf: string, ref: string, dates: readonly string[], amount = 39.46) =>
  db.query(
    `INSERT INTO bond_terms (as_of, ref, terms_sha256, maturity, payment_schedule, observed_at,
                             parser_version)
     VALUES ($1, $2, '', NULL, $3, now(), '2')`,
    [asOf, ref, JSON.stringify(dates.map((date) => ({ date, amount })))],
  );
const ARCHIVE: [asOf: string, price: number][] = [
  ['2026-07-26', 10.2],
  ['2026-07-27', 10.35],
];

let db: PGlite;
let rate: StoredRate | undefined;
let opened: number;
let ended: number;

const event = (headers: Record<string, string> = {}, sub = SUB, email = EMAIL): ApiEvent => ({
  routeKey: ROUTE,
  headers,
  requestContext: { authorizer: { jwt: { claims: { token_use: 'id', sub, email } } } },
});

/** A request to one of the five routes, each with a query it accepts unless given one; `null` is
 *  no query string at all, which payload 2.0 sends as no field. */
const ACCEPTED: Record<string, Record<string, string> | null> = {
  [ROUTE]: null,
  [SERIES_ROUTE]: { period: 'all' },
  [BALANCES_ROUTE]: {},
  [DAY_ROUTE]: { date: TODAY },
  [QUOTES_ROUTE]: null,
};
const on = (
  routeKey: string,
  query: Record<string, string> | null = ACCEPTED[routeKey],
  headers: Record<string, string> = {},
  sub = SUB,
  email = EMAIL,
): ApiEvent => ({
  ...event(headers, sub, email),
  routeKey,
  ...(query === null ? {} : { queryStringParameters: query }),
});
const ROUTES = [ROUTE, SERIES_ROUTE, BALANCES_ROUTE, DAY_ROUTE, QUOTES_ROUTE];

/** The rows the route reads, as core's bodies take them: the fixture and the archive's rows. */
const rowsOf = (
  ledger: LedgerRows,
  archiveRows = ARCHIVE.map(([asOf, price]) => ({ ref: ENERGY_REF, asOf, price })),
) => ({
  assets: ledger.assets,
  transactions: ledger.transactions,
  userPrices: ledger.userPrices,
  archiveRows,
  paymentDates: [],
  today: TODAY,
});

const deps = (over: Partial<ViewDeps> = {}): ViewDeps => ({
  user: db as unknown as SqlClient,
  archive: async () => {
    opened += 1;
    return {
      query: (text: string, values?: unknown[]) => db.query(text, values),
      end: async () => {
        ended += 1;
      },
    } as unknown as Awaited<ReturnType<ViewDeps['archive']>>;
  },
  rate: { served: async () => rate },
  now: () => NOW,
  derivationId: 'derivation-a',
  ...over,
});

const observe = (asOf: string, ref: string, price: number) =>
  db.query(
    `INSERT INTO price_observation (as_of, instrument_ref, basis, source, price, observed_at,
                                    parser_version)
     VALUES ($1, $2, 'sell', 'inzhur', $3, now(), '2')`,
    [asOf, ref, price],
  );

const tagOf = async (d = deps(), e = event()) => {
  const res = (await view(d, e)) as ApiResult;
  expect(res.statusCode).toBe(200);
  return res.headers.etag;
};

/** A 200's body as the browser reads it: decoded by the coding it names, plain when it names none. */
const decoded = (res: ApiResult): unknown => {
  const coding = res.headers['content-encoding'];
  if (coding === undefined) {
    expect(res).not.toHaveProperty('isBase64Encoded');
    return JSON.parse(res.body);
  }
  expect(res).toHaveProperty('isBase64Encoded', true);
  const bytes = Buffer.from(res.body, 'base64');
  return JSON.parse((coding === 'br' ? brotliDecompressSync(bytes) : gunzipSync(bytes)).toString());
};

// The archive's tables from `ensureSchema` itself, as `sell-observations.test.ts` builds them: an
// observe over an empty archive leaves nothing else, so `userDb` keeps them and empties them.
const archiveTables = async (cluster: PGlite) => {
  vi.mocked(connect).mockResolvedValue({
    query: (text: string, values?: unknown[]) =>
      cluster.query(text.replace(/\bINDEX\s+ASYNC\b/i, 'INDEX'), values),
    end: async () => {},
  } as unknown as Awaited<ReturnType<typeof connect>>);
  await capture({ observe: { source: 'inzhur', from: '2026-09-01', to: '2026-09-01' } });
};

beforeEach(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  db = await userDb(archiveTables);
  vi.mocked(connect).mockReset();
  vi.mocked(connect).mockRejectedValue(new Error('no cluster in a test'));
  await insertUser(db, SUB, EMAIL);
  await writeLedger(db, SUB, LEDGER);
  for (const [asOf, price] of ARCHIVE) await observe(asOf, ENERGY_REF, price);
  vi.stubEnv('OPEN_REGISTRATION', 'false');
  rate = RATE;
  opened = 0;
  ended = 0;
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  tagScheme.salt = '';
});

const byDateThenId = (a: Transaction, b: Transaction) =>
  a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

/** Every number in a value, so a NaN or an infinity cannot reach JSON as `null` unnoticed. */
const numbers = (value: unknown): number[] =>
  typeof value === 'number'
    ? [value]
    : value !== null && typeof value === 'object'
      ? Object.values(value).flatMap(numbers)
      : [];

describe('a signed-in caller gets every figure in one answer', () => {
  it('answers every period and every screen to one request with no parameter', async () => {
    const res = (await view(deps(), event())) as ApiResult;
    expect(res.statusCode).toBe(200);
    const { view: body } = JSON.parse(res.body) as { view: Record<string, unknown> };
    expect(Object.keys(body.periods as object).sort()).toEqual([...PERIOD_OPTIONS].sort());
    expect(Object.keys(body).sort()).toEqual(
      ['allocation', 'attributes', 'balances', 'capital', 'payouts', 'periods', 'portfolio'].sort(),
    );
  });

  // The criterion: the route's body is core's, computed here straight from the fixture.
  it('answers buildView over the same rows, with the rate beside it', async () => {
    const transactions = [...LEDGER.transactions].sort(byDateThenId);
    const index = (id: string) => LEDGER.assets.findIndex((a) => a.id === id);
    const user = [...LEDGER.userPrices].sort(
      (a, b) => index(a.assetId) - index(b.assetId) || a.asOf.localeCompare(b.asOf),
    );
    const archive: PriceRow[] = ARCHIVE.map(([asOf, price]) => ({ assetId: ENERGY, asOf, price }));
    const assets = [...LEDGER.assets].sort(
      (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
    );
    // The fixture stamps every price with the clock; the stamp is a fact of the day, so pin it.
    await db.query(`UPDATE user_price SET observed_at = '2026-07-20T10:15:30Z'`);
    const witnessed = user.map((p) => ({ ...p, observedAt: '2026-07-20T10:15:30' }));
    const expected = {
      view: buildView({
        assets: LEDGER.assets,
        transactions,
        snapshots: rebuildSnapshots(LEDGER.assets, transactions, { user, archive }, TODAY),
        today: TODAY,
      }),
      fx: RATE,
      assets,
      transactions,
      today: dayQuotes(transactions, { user: witnessed, archive }, TODAY),
      deleteCounts: deleteCounts(assets, transactions, user),
      etag: dataTag(SUB, '0'),
    };
    expect(numbers(expected).every(Number.isFinite)).toBe(true);
    const res = (await view(deps(), event())) as ApiResult;
    expect(JSON.parse(res.body)).toEqual(JSON.parse(JSON.stringify(expected)));
    // The same rows under each coding the route can send.
    for (const accept of ['br', 'gzip']) {
      const coded = (await view(deps(), event({ 'accept-encoding': accept }))) as ApiResult;
      expect(coded.headers['content-encoding']).toBe(accept);
      expect(decoded(coded)).toEqual(JSON.parse(JSON.stringify(expected)));
    }
  });

  // #733 draws a line per asset row from it, with no paged read of /view/balances.
  it("carries each asset's value series beside the capital's chart", async () => {
    const res = (await view(deps(), event())) as ApiResult;
    const { byAsset } = (JSON.parse(res.body) as { view: View }).view.balances;
    expect(byAsset.length).toBeGreaterThan(0);
    const keyed = new Set(byAsset.flatMap((p) => Object.keys(p)));
    for (const asset of LEDGER.assets) expect(keyed.has(asset.id)).toBe(true);
  });

  it('opens the archive for a linked ledger, and closes it', async () => {
    await view(deps(), event());
    expect([opened, ended]).toEqual([1, 1]);
  });

  it('opens no archive for a ledger that links nothing', async () => {
    await db.query('UPDATE asset SET provider_kind = NULL, provider_ref = NULL');
    await tagOf();
    expect(opened).toBe(0);
  });

  it('opens no archive while every row is dated after today', async () => {
    await tagOf(deps({ now: () => Date.parse('2026-01-01T09:00:00Z') }));
    expect(opened).toBe(0);
  });

  it('asks for the rate of the day the body is built for', async () => {
    const asked: string[] = [];
    // A tenth of a second before midnight in Kyiv.
    const now = () => Date.parse('2026-07-28T20:59:59.900Z');
    await tagOf(
      deps({
        now,
        rate: {
          served: async (_client, day) => {
            asked.push(day);
            return rate;
          },
        },
      }),
    );
    expect(asked).toEqual([TODAY]);
  });

  it('sends a missing rate as null', async () => {
    rate = undefined;
    const res = (await view(deps(), event())) as ApiResult;
    expect(JSON.parse(res.body).fx).toBeNull();
  });

  // A row under the fund's ref too, which the archive never writes: the fund is refused by its
  // kind, not by the row's absence.
  it('hands the build each linked bond’s payment dates and schedule, and none for a fund', async () => {
    await linkBond();
    await terms('2026-07-27', BOND_REF, PAYMENT_DATES);
    await terms('2026-07-27', ENERGY_REF, ['2026-08-01']);
    vi.mocked(buildView).mockClear();

    expect((await view(deps(), event())).statusCode).toBe(200);
    expect(vi.mocked(buildView)).toHaveBeenCalledTimes(1);
    const [input] = vi.mocked(buildView).mock.calls[0];
    expect(input.paymentDates).toEqual(new Map([[BOND, PAYMENT_DATES]]));
    expect(input.schedules).toEqual(
      new Map([[BOND, PAYMENT_DATES.map((date) => ({ date, amount: 39.46 }))]]),
    );
  });
});

describe('the read’s validator', () => {
  it('is weak', async () => {
    expect(await tagOf()).toMatch(/^W\/"[A-Za-z0-9_-]+"$/);
  });

  it('is the same for the same inputs', async () => {
    expect(await tagOf()).toBe(await tagOf());
  });

  // ONE TEST PER INPUT: composing is only sound while the set is complete, and nothing else
  // documents it. Each moves exactly one.
  it('moves with the caller: two people with identical rows never share one', async () => {
    await insertUser(db, TWIN, TWIN_EMAIL);
    await writeLedger(db, TWIN, LEDGER);
    const [mine, theirs] = [await tagOf(), await tagOf(deps(), event({}, TWIN, TWIN_EMAIL))];
    const versions = await db.query<{ v: string }>('SELECT data_version::text AS v FROM app_user');
    expect(versions.rows.map((r) => r.v)).toEqual(['0', '0']);
    expect(theirs).not.toBe(mine);
  });

  it('moves with the stored version', async () => {
    const before = await tagOf();
    await db.query('UPDATE app_user SET data_version = data_version + 1 WHERE user_id = $1', [SUB]);
    expect(await tagOf()).not.toBe(before);
  });

  // The owner's ruling on #190: the strong tag a write sends back rides in the body.
  it('carries the write’s strong tag in its body, apart from its own weak one', async () => {
    const etagOf = async () =>
      (JSON.parse(((await view(deps(), event())) as ApiResult).body) as { etag: string }).etag;
    expect(await etagOf()).toBe(dataTag(SUB, '0'));
    await db.query('UPDATE app_user SET data_version = data_version + 1 WHERE user_id = $1', [SUB]);
    expect(await etagOf()).toBe(dataTag(SUB, '1'));
  });

  // A deploy that builds that tag another way moves no other input. The held validator must still
  // miss, or the answer is a 304 whose tab keeps a tag no write matches.
  it('moves with how the write’s strong tag is built: a held validator is answered in full', async () => {
    const read = async (headers: Record<string, string> = {}) =>
      (await view(deps(), event(headers))) as ApiResult;
    const held = await read();
    tagScheme.salt = 'rebuilt:';
    const again = await read({ 'if-none-match': held.headers.etag });
    expect(again.statusCode).toBe(200);
    const [before, after] = [held, again].map((r) => (JSON.parse(r.body) as { etag: string }).etag);
    expect(after).toBe(dataTag(SUB, '0'));
    expect(after).not.toBe(before);
  });

  it('names the account in that strong tag: two people with identical rows share none', async () => {
    await insertUser(db, TWIN, TWIN_EMAIL);
    await writeLedger(db, TWIN, LEDGER);
    const etagOf = async (e = event()) =>
      (JSON.parse(((await view(deps(), e)) as ApiResult).body) as { etag: string }).etag;
    const [mine, theirs] = [await etagOf(), await etagOf(event({}, TWIN, TWIN_EMAIL))];
    const versions = await db.query<{ v: string }>(
      'SELECT DISTINCT data_version::text AS v FROM app_user',
    );
    expect(versions.rows).toEqual([{ v: '0' }]);
    expect(theirs).not.toBe(mine);
  });

  it('moves with the archive rows the ledger reads', async () => {
    const before = await tagOf();
    await observe('2026-07-28', ENERGY_REF, 10.4);
    expect(await tagOf()).not.toBe(before);
  });

  it('moves with the payment dates a linked bond is served', async () => {
    await linkBond();
    await terms('2026-07-27', BOND_REF, PAYMENT_DATES);
    const before = await tagOf();
    await terms('2026-07-28', BOND_REF, ['2026-02-25', '2026-08-25', '2027-02-24']);
    expect(await tagOf()).not.toBe(before);
  });

  it('moves with an amount of the schedule a linked bond is served', async () => {
    await linkBond();
    await terms('2026-07-27', BOND_REF, PAYMENT_DATES);
    const before = await tagOf();
    await db.query(`DELETE FROM bond_terms`);
    await terms('2026-07-27', BOND_REF, PAYMENT_DATES, 40);
    expect(await tagOf()).not.toBe(before);
  });

  it('moves with the rate served', async () => {
    const before = await tagOf();
    rate = { ...RATE, rate: 41.5 };
    expect(await tagOf()).not.toBe(before);
  });

  // A fallback rate from an earlier day tags apart from today's, even at the same value.
  it('moves with the day the rate is for', async () => {
    const before = await tagOf();
    rate = { ...RATE, date: '2026-07-27' };
    expect(await tagOf()).not.toBe(before);
  });

  it('moves with the Kyiv day', async () => {
    // 23:59 and 00:00 in Kyiv, summer time.
    const late = await tagOf(deps({ now: () => Date.parse('2026-07-28T20:59:00Z') }));
    const next = await tagOf(deps({ now: () => Date.parse('2026-07-28T21:00:00Z') }));
    expect(late).toBe(await tagOf());
    expect(next).not.toBe(late);
  });

  it('moves with the derivation identifier', async () => {
    expect(await tagOf(deps({ derivationId: 'derivation-b' }))).not.toBe(await tagOf());
  });
});

// The settings ride `GET /me`, read beside this on every load, so no read here carries them (#600).
describe('the account’s settings are no part of the read', () => {
  const store = (text: string | null) =>
    db.query('UPDATE app_user SET settings = $2 WHERE user_id = $1', [SUB, text]);
  const routes = [undefined, SERIES_ROUTE, BALANCES_ROUTE, DAY_ROUTE, QUOTES_ROUTE];
  const eventOf = (route?: string) => (route === undefined ? event() : on(route));

  it('carries no settings in any of the five bodies, stored ones included', async () => {
    await store('{"period":"3m","language":"en"}');
    for (const route of routes) {
      const body = JSON.parse(((await view(deps(), eventOf(route))) as ApiResult).body);
      expect([route, Object.keys(body)]).toEqual([route, expect.not.arrayContaining(['settings'])]);
    }
  });

  it('keeps every tag when a setting changes', async () => {
    const tags = async () => Promise.all(routes.map((route) => tagOf(deps(), eventOf(route))));
    const before = await tags();
    await store('{"period":"3m"}');
    expect(await tags()).toEqual(before);
  });

  // The deploy smoke test keeps the body's keys by hand, in a step only the post-merge deploy runs.
  it('answers the keys the deploy smoke test expects', async () => {
    const workflow = readFileSync(
      new URL('../../.github/workflows/deploy-backend.yml', import.meta.url),
      'utf8',
    );
    const pinned = [
      ...workflow.matchAll(
        /const keys = Object\.keys\(JSON\.parse\(ok\.body\)\)\.join\(\);\s+if \(keys !== '([^']*)'/g,
      ),
    ];
    expect(pinned).toHaveLength(1);
    const body = JSON.parse(((await view(deps(), event())) as ApiResult).body);
    expect(pinned[0][1]).toBe(Object.keys(body).join());
  });
});

describe('the rows and facts the editors read', () => {
  const REIT = LEDGER.assets[SEED_ASSETS.findIndex((a) => a.id === 'reit')].id;
  const NEW_ID = '00000000-0000-4000-8000-0000000000f1';
  const deposit = (date: string): Transaction => ({
    id: NEW_ID,
    date,
    type: 'deposit',
    assetId: '',
    amount: 100,
  });
  const answer = async () =>
    JSON.parse(((await view(deps(), event())) as ApiResult).body) as ViewBody & { etag: string };

  it('answers every asset and every transaction, rows dated after today included', async () => {
    await writeLedger(db, SUB, {
      assets: [],
      transactions: [deposit('2026-08-15')],
      userPrices: [],
    });
    const body = await answer();
    expect(body.assets.map((a) => a.id).sort()).toEqual(LEDGER.assets.map((a) => a.id).sort());
    expect(body.transactions.map((t) => t.id).sort()).toEqual(
      [...LEDGER.transactions.map((t) => t.id), NEW_ID].sort(),
    );
    expect(body.transactions.at(-1)?.id).toBe(NEW_ID);
  });

  // A deposit today makes today a grid day, and the archive prices the fund today: the rebuilt
  // series quotes it, and the user recorded nothing.
  it('reports only the quotes the user recorded, not a carried grid day or an archive price', async () => {
    await writeLedger(db, SUB, { assets: [], transactions: [deposit(TODAY)], userPrices: [] });
    await observe(TODAY, ENERGY_REF, 10.4);
    const { today } = await answer();
    expect(today.date).toBe(TODAY);
    expect(today.quotes).toEqual({});
    expect(today.previous[REIT]).toEqual({ value: 68702.1, date: '2026-07-27' });
    // The baseline is priced as the capital prices the day: the archive's 27th at 6 000 units, not
    // the user's 25th, and not today's.
    expect(today.previous[ENERGY]).toEqual({ value: 62100, date: '2026-07-27' });
  });

  it('reports a quote the user recorded today, and the last before it', async () => {
    await db.query(
      `INSERT INTO user_price (dataset_id, asset_id, as_of, price, observed_at)
       SELECT dataset_id, $1, $2, 11, now() FROM app_user WHERE user_id = $3`,
      [REIT, TODAY, SUB],
    );
    const { today } = await answer();
    expect(Object.keys(today.quotes)).toEqual([REIT]);
    expect(today.previous[REIT]).toEqual({ value: 68702.1, date: '2026-07-27' });
  });

  it('names the latest witness time of the user’s prices, whichever day carries it', async () => {
    await db.query('UPDATE user_price SET observed_at = NULL');
    expect((await answer()).today.savedAt).toBeNull();
    await db.query(`UPDATE user_price SET observed_at = '2026-07-20T10:15:30Z' WHERE as_of = $1`, [
      '2026-02-03',
    ]);
    await db.query(`UPDATE user_price SET observed_at = '2026-07-01T08:00:00Z' WHERE as_of = $1`, [
      '2026-07-27',
    ]);
    expect((await answer()).today.savedAt).toBe('2026-07-20T10:15:30');
  });

  // The count is what `asset.delete` removes: every price row of the asset, a day its position holds
  // none included.
  it('counts the rows deleting each asset removes', async () => {
    const quoted = LEDGER.assets[SEED_ASSETS.findIndex((a) => a.id === 'ovdp6475')].id;
    await db.query(
      `INSERT INTO user_price (dataset_id, asset_id, as_of, price, observed_at)
       SELECT dataset_id, $1, '2026-01-01', 100, now() FROM app_user WHERE user_id = $2`,
      [quoted, SUB],
    );
    const { deleteCounts: counted } = await answer();
    const rows = async (table: string, assetId: string) =>
      (
        await db.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM ${table} WHERE asset_id = $1`,
          [assetId],
        )
      ).rows[0].n;
    for (const { id } of LEDGER.assets) {
      const before = {
        transactions: await rows('"transaction"', id),
        quoteDays: await rows('user_price', id),
      };
      expect(counted[id]).toEqual(before);
      expect(await deleteAsset(db as unknown as SqlClient, SUB, id, 10_000)).toEqual({
        deleted: before.transactions + before.quoteDays + 1,
      });
    }
    expect(counted[quoted].quoteDays).toBeGreaterThan(0);
  });

  it('lists the body’s keys exactly, as the published example does', async () => {
    const keys = ['view', 'fx', 'assets', 'transactions', 'today', 'deleteCounts', 'etag'];
    const body = await answer();
    expect(Object.keys(body)).toEqual(keys);
    expect(Object.keys(body.today)).toEqual(['date', 'quotes', 'previous', 'savedAt']);
    const document = JSON.parse(
      readFileSync(new URL('../../docs/reference/openapi.json', import.meta.url), 'utf8'),
    );
    const example =
      document.paths['/view'].get.responses['200'].content['application/json'].examples.view.value;
    expect(Object.keys(example)).toEqual(keys);
    expect(Object.keys(example.today)).toEqual(Object.keys(body.today));
  });
});

describe('a repeated request', () => {
  it('is answered 304 with the validator and the cache policy, and nothing else', async () => {
    const etag = await tagOf();
    const res = (await view(deps(), event({ 'if-none-match': etag }))) as EmptyResult;
    // RFC 9110 §15.4.5: a 304 carries the Vary a 200 to the same request would.
    expect(res).toEqual({
      statusCode: 304,
      headers: { etag, 'cache-control': 'private, no-cache', vary: 'accept-encoding' },
    });
    expect('body' in res).toBe(false);
    expect('content-type' in res.headers).toBe(false);
  });

  // RFC 9110 §13.1.2: If-None-Match compares weakly, so the tag without its `W/` still matches.
  it('matches by weak comparison', async () => {
    const etag = await tagOf();
    const res = await view(deps(), event({ 'if-none-match': etag.slice(2) }));
    expect(res.statusCode).toBe(304);
  });

  it('matches a list holding the tag anywhere', async () => {
    const etag = await tagOf();
    const res = await view(deps(), event({ 'if-none-match': `W/"elsewhere", ${etag}` }));
    expect(res.statusCode).toBe(304);
  });

  it('matches *, a current representation always existing', async () => {
    expect((await view(deps(), event({ 'if-none-match': '*' }))).statusCode).toBe(304);
  });

  it('answers in full to a tag it did not give', async () => {
    const res = await view(deps(), event({ 'if-none-match': 'W/"elsewhere"' }));
    expect(res.statusCode).toBe(200);
  });
});

describe('the read’s validator is no write precondition', () => {
  // RFC 9110 §13.1.1: If-Match compares strongly, and a weak tag never matches strongly.
  it('fails If-Match with its own tag', async () => {
    const etag = await tagOf();
    const res = (await view(deps(), event({ 'if-match': etag }))) as ApiResult;
    expect([res.statusCode, res.body]).toEqual([412, '{"error":"precondition_failed"}']);
  });

  it('fails If-Match with its own tag stripped of W/', async () => {
    const etag = await tagOf();
    expect((await view(deps(), event({ 'if-match': etag.slice(2) }))).statusCode).toBe(412);
  });

  it('passes If-Match: *', async () => {
    expect((await view(deps(), event({ 'if-match': '*' }))).statusCode).toBe(200);
  });
});

describe('what a browser may keep and read', () => {
  it('may be stored by the browser alone, and revalidated every time', async () => {
    const res = (await view(deps(), event())) as ApiResult;
    expect(res.headers['cache-control']).toBe('private, no-cache');
    expect(res.headers['cache-control']).not.toContain('must-revalidate');
  });

  // The identifier is in the tag too, so a client holding an older one never gets a 304 for it.
  it('names the derivation it was built by, which a client of an older one can compare', async () => {
    const older = await tagOf(deps({ derivationId: 'derivation-a' }));
    const res = (await view(
      deps({ derivationId: 'derivation-b' }),
      event({ 'if-none-match': older }),
    )) as ApiResult;
    expect(res.statusCode).toBe(200);
    expect(res.headers['derivation-id']).toBe('derivation-b');
  });

  it('exposes exactly the headers a script reads', () => {
    expect([...EXPOSED].sort()).toEqual(['derivation-id', 'etag', 'location']);
  });

  it('carries the identifier the build defined', () => {
    expect(derivationId()).toMatch(/^[0-9a-f]{40}$/);
  });
});

describe('the body’s coding follows Accept-Encoding', () => {
  const asked = async (accept?: string) =>
    (await view(
      deps(),
      event(accept === undefined ? {} : { 'accept-encoding': accept }),
    )) as ApiResult;

  // The wiring: a browser's header coded brotli, a refused brotli gzip. `http.test.ts` reads the
  // header's grammar.
  it.each([
    ['gzip, deflate, br, zstd', 'br'],
    ['gzip;q=1, br;q=0', 'gzip'],
  ])(
    'answers Accept-Encoding %s coded %s, and it decodes to the plain body',
    async (accept, coding) => {
      const plain = await asked();
      const res = await asked(accept);
      expect(res.statusCode).toBe(200);
      expect(res.headers['content-encoding']).toBe(coding);
      expect(decoded(res)).toEqual(JSON.parse(plain.body));
    },
  );

  it.each([undefined, 'identity'])('answers Accept-Encoding %s plain', async (accept) => {
    const res = await asked(accept);
    expect(res.statusCode).toBe(200);
    expect(res.headers).not.toHaveProperty('content-encoding');
    expect(res).not.toHaveProperty('isBase64Encoded');
    expect(JSON.parse(res.body)).toHaveProperty('view');
  });

  // RFC 9110 §8.8.1: a weak tag may group the codings of one selected representation.
  it('names Vary: accept-encoding and the same weak tag whatever the coding', async () => {
    const plain = await asked();
    for (const accept of ['br', 'gzip', 'identity']) {
      const res = await asked(accept);
      expect(res.headers.vary).toBe('accept-encoding');
      expect(res.headers.etag).toBe(plain.headers.etag);
      expect(res.headers['content-type']).toBe('application/json');
      expect(res.headers['cache-control']).toBe(plain.headers['cache-control']);
      expect(res.headers['derivation-id']).toBe(plain.headers['derivation-id']);
    }
  });

  it('answers a coded body’s tag 304', async () => {
    const etag = (await asked('br')).headers.etag;
    const res = await view(deps(), event({ 'if-none-match': etag, 'accept-encoding': 'br' }));
    expect(res.statusCode).toBe(304);
  });
});

describe.each(ROUTES)('the gate of %s', (route) => {
  it('tells a pending applicant to wait', async () => {
    await db.query("UPDATE app_user SET status = 'pending', decided_at = NULL, decided_by = NULL");
    const res = (await view(deps(), on(route))) as ApiResult;
    expect([res.statusCode, res.body]).toEqual([403, '{"error":"pending"}']);
  });

  it('tells a rejected applicant to stop', async () => {
    await db.query("UPDATE app_user SET status = 'rejected'");
    const res = (await view(deps(), on(route))) as ApiResult;
    expect([res.statusCode, res.body]).toEqual([403, '{"error":"rejected"}']);
  });

  it('tells a caller with no row that there is no application', async () => {
    const res = (await view(deps(), on(route, undefined, {}, TWIN, TWIN_EMAIL))) as ApiResult;
    expect([res.statusCode, res.body]).toEqual([403, '{"error":"no_application"}']);
  });

  it('asks a caller whose row holds no terms version to accept them', async () => {
    await db.query('UPDATE app_user SET terms_version = NULL, terms_accepted_at = NULL');
    const res = (await view(deps(), on(route))) as ApiResult;
    expect([res.statusCode, res.body]).toEqual([403, '{"error":"terms"}']);
  });

  it('answers an account a scheduled deletion holds with the date, and reads nothing', async () => {
    await db.query(
      "UPDATE app_user SET deletion_due = '2099-12-31', deletion_requested_at = now()",
    );
    const res = (await view(deps(), on(route))) as ApiResult;
    expect([res.statusCode, res.body]).toEqual([
      403,
      '{"error":"scheduled","date":"2099-12-31","cancellable":false}',
    ]);
  });

  it('refuses the demo as a non-caller', async () => {
    await insertUser(db, DEMO_USER_ID, DEMO_USER_EMAIL, 'active', 'demo');
    const res = (await view(deps(), on(route, undefined, {}, TWIN, DEMO_USER_EMAIL))) as ApiResult;
    expect([res.statusCode, res.body]).toEqual([403, '{"error":"forbidden"}']);
  });

  it('refuses an active super-admin, whose account administers and holds no portfolio', async () => {
    await db.query("UPDATE app_user SET role = 'super_admin'");
    const res = (await view(deps(), on(route))) as ApiResult;
    expect([res.statusCode, res.body]).toEqual([403, '{"error":"forbidden"}']);
  });
});

describe('a failure answers rather than throws', () => {
  it('answers a refused archive with its own 500, and closes the connection', async () => {
    const res = (await view(
      deps({
        archive: async () => {
          opened += 1;
          return {
            query: async () => {
              throw Object.assign(new Error('role not mapped'), { code: '28000' });
            },
            end: async () => {
              ended += 1;
            },
          } as unknown as Awaited<ReturnType<ViewDeps['archive']>>;
        },
      }),
      event(),
    )) as ApiResult;
    expect([res.statusCode, res.body]).toEqual([500, '{"error":"internal"}']);
    expect([opened, ended]).toEqual([1, 1]);
  });

  // The handler ends the user connection once this answers, and a missing rate is being stored on
  // it: a refused archive must not answer first.
  it('answers a refused archive only once the rate read has finished', async () => {
    let finished = false;
    const res = await view(
      deps({
        archive: async () => {
          throw Object.assign(new Error('role not mapped'), { code: '28000' });
        },
        rate: {
          served: async () => {
            await new Promise((resolve) => setTimeout(resolve, 50));
            finished = true;
            return rate;
          },
        },
      }),
      event(),
    );
    expect(res.statusCode).toBe(500);
    expect(finished).toBe(true);
  });

  // One error is thrown and answered; the other would leave no trace, a transport failure logging
  // no metric line of its own.
  it('logs the archive’s failure when the rate read fails too', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const unreachable = new Error('archive unreachable');
    const res = await view(
      deps({
        archive: async () => {
          throw unreachable;
        },
        rate: {
          served: async () => {
            throw new Error('rate store failed');
          },
        },
      }),
      event(),
    );
    expect(res.statusCode).toBe(500);
    expect(logged.mock.calls.some((call) => call.includes(unreachable))).toBe(true);
  });

  // A route the template adds without a branch here: answered, and named in the log.
  it('answers a route it does not serve with a 500 that names it', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await viewRoute(deps(), on('GET /view/other', null));
    expect(res).toEqual(expect.objectContaining({ statusCode: 500, body: '{"error":"internal"}' }));
    expect(logged.mock.calls.some((call) => call.includes('GET /view/other'))).toBe(true);
  });

  it.each(ROUTES)('answers a connection failure on %s with its own 500', async (route) => {
    const res = await rawHandler(on(route));
    record(on(route), res);
    expect(res).toEqual(expect.objectContaining({ statusCode: 500, body: '{"error":"internal"}' }));
  });

  it.each([SERIES_ROUTE, BALANCES_ROUTE, DAY_ROUTE, QUOTES_ROUTE])(
    'answers a refused archive on %s with a 500',
    async (route) => {
      const res = (await view(
        deps({
          archive: async () => {
            throw Object.assign(new Error('role not mapped'), { code: '28000' });
          },
        }),
        on(route),
      )) as ApiResult;
      expect([res.statusCode, res.body]).toEqual([500, '{"error":"internal"}']);
    },
  );
});

/** A 200's parsed body, the status checked first. */
const bodyOf = async <T>(e: ApiEvent, d = deps()): Promise<T> => {
  const res = (await view(d, e)) as ApiResult;
  expect([res.statusCode, res.body.slice(0, 80)]).toEqual([200, res.body.slice(0, 80)]);
  return JSON.parse(res.body) as T;
};

describe('GET /view/series answers one period’s curve', () => {
  // A ledger held since the January before, so the six windows open on six days.
  const LONG = withUuids(LONG_ROWS);
  const seriesOf = (period: string) =>
    bodyOf<{ period: string; series: unknown[] }>(
      on(SERIES_ROUTE, { period }, {}, TWIN, TWIN_EMAIL),
    );

  beforeEach(async () => {
    await insertUser(db, TWIN, TWIN_EMAIL);
    await writeLedger(db, TWIN, LONG);
  });

  it.each(PERIOD_OPTIONS)(
    '%s: core’s curve for that period, over the caller’s rows',
    async (period) => {
      expect(await seriesOf(period)).toEqual(
        JSON.parse(JSON.stringify(seriesBody(rowsOf(LONG, []), period))),
      );
    },
  );

  it('answers each period a curve no other period gets', async () => {
    const curves: string[] = [];
    for (const period of PERIOD_OPTIONS)
      curves.push(JSON.stringify((await seriesOf(period)).series));
    expect(new Set(curves).size).toBe(PERIOD_OPTIONS.length);
  });

  it('reads the archive as GET /view does', async () => {
    expect(await bodyOf(on(SERIES_ROUTE, { period: '1m' }))).toEqual(
      JSON.parse(JSON.stringify(seriesBody(rowsOf(LEDGER), '1m'))),
    );
  });
});

describe('GET /view/balances answers one page of the table', () => {
  type Page = {
    assets: string[];
    rows: unknown[];
    page: number;
    total: number;
    next: number | null;
  };
  const expected = (page: number) => JSON.parse(JSON.stringify(balancesBody(rowsOf(LEDGER), page)));

  it('answers the first page to a request naming none', async () => {
    expect(await bodyOf(on(BALANCES_ROUTE, {}))).toEqual(expected(0));
    expect(await bodyOf(on(BALANCES_ROUTE, null))).toEqual(expected(0));
  });

  it('answers the page asked for', async () => {
    expect(await bodyOf(on(BALANCES_ROUTE, { page: '3' }))).toEqual(expected(3));
  });

  // The constant is mocked to 5 for this file: a route cutting its own pages would answer 6.
  it('pages by the size core names', async () => {
    const first = await bodyOf<Page>(on(BALANCES_ROUTE, { page: '0' }));
    expect([first.rows.length, first.next]).toEqual([5, 1]);
  });

  it('names no next on the last page, and answers past it with no rows', async () => {
    const { total } = await bodyOf<Page>(on(BALANCES_ROUTE, { page: '0' }));
    const last = Math.ceil(total / 5) - 1;
    expect((await bodyOf<Page>(on(BALANCES_ROUTE, { page: String(last) }))).next).toBeNull();
    const past = await bodyOf<Page>(on(BALANCES_ROUTE, { page: String(last + 1) }));
    expect([past.rows, past.page, past.next]).toEqual([[], last + 1, null]);
  });

  it('names the caller’s assets, the cells’ order', async () => {
    const { assets } = await bodyOf<Page>(on(BALANCES_ROUTE, {}));
    expect([...assets].sort()).toEqual(LEDGER.assets.map((a) => a.id).sort());
  });
});

describe('GET /view/day answers a day’s recorded quotes', () => {
  const REIT = LEDGER.assets[SEED_ASSETS.findIndex((a) => a.id === 'reit')].id;
  const STAMP = '2026-07-20T10:15:30';
  const dayOf = (date: string, sub = SUB, email = EMAIL) =>
    bodyOf<DayQuotes>(on(DAY_ROUTE, { date }, {}, sub, email));

  // The fixture stamps every price with the clock; the stamp is a fact of the answer, so pin it.
  beforeEach(async () => {
    await db.query(`UPDATE user_price SET observed_at = '2026-07-20T10:15:30Z'`);
  });

  it.each(['2026-02-03', '2026-05-14', '2026-07-25', '2026-07-27', TODAY])(
    '%s: core’s facts for that day, over the caller’s rows',
    async (date) => {
      const witnessed = LEDGER.userPrices.map((p) => ({ ...p, observedAt: STAMP }));
      const archive = ARCHIVE.map(([asOf, price]) => ({ assetId: ENERGY, asOf, price }));
      expect(await dayOf(date)).toEqual(
        JSON.parse(
          JSON.stringify(dayQuotes(LEDGER.transactions, { user: witnessed, archive }, date)),
        ),
      );
    },
  );

  it('is the facts GET /view carries, when the day asked for is the caller’s', async () => {
    const { today } = await bodyOf<ViewBody>(on(ROUTE));
    expect(await dayOf(TODAY)).toEqual(today);
  });

  it('names the quotes the user recorded that day and the last recorded before it', async () => {
    const day = await dayOf('2026-07-27');
    expect(day.quotes).toEqual({ [REIT]: 68702.1 });
    expect(day.previous[REIT]).toEqual({ value: 68629.36, date: '2026-07-25' });
    expect(day.savedAt).toBe(STAMP);
  });

  it('answers a day after today with no quote, and the last recorded before it', async () => {
    const day = await dayOf('2026-08-15');
    expect(day.quotes).toEqual({});
    expect(day.previous[REIT]).toEqual({ value: 68702.1, date: '2026-07-27' });
  });

  it('answers a day before the first row with nothing recorded before it', async () => {
    expect(await dayOf('2026-02-02')).toEqual({
      date: '2026-02-02',
      quotes: {},
      previous: {},
      savedAt: STAMP,
    });
  });

  it('answers a ledger with no row, without a quote or a stamp', async () => {
    await insertUser(db, TWIN, TWIN_EMAIL);
    expect(await dayOf('2026-07-27', TWIN, TWIN_EMAIL)).toEqual({
      date: '2026-07-27',
      quotes: {},
      previous: {},
      savedAt: null,
    });
  });

  it('values a position bought back at the day’s units and the last price before it', async () => {
    await writeLedger(db, SUB, {
      assets: [],
      transactions: [
        {
          id: '00000000-0000-4000-8000-0000000000f2',
          date: '2026-07-01',
          type: 'sell',
          assetId: BOND,
          amount: 15800,
          quantity: 15,
        },
        {
          id: '00000000-0000-4000-8000-0000000000f3',
          date: '2026-07-27',
          type: 'buy',
          assetId: BOND,
          amount: 10500,
          quantity: 10,
        },
      ],
      userPrices: [],
    });
    const day = await dayOf(TODAY);
    // 10 units at 25.07's 15 846,30 / 15; REIT as recorded; ENERGY at the archive's 27th.
    expect(day.previous[BOND]).toEqual({ value: 10564.2, date: '2026-07-25' });
    expect(day.previous[REIT]).toEqual({ value: 68702.1, date: '2026-07-27' });
    expect(day.previous[ENERGY]).toEqual({ value: 62100, date: '2026-07-27' });
  });

  // 2026-07-26 is a grid day the archive prices the fund on, and the user recorded nothing.
  it('answers a day with no recorded quote with the last before it, carried', async () => {
    const day = await dayOf('2026-07-26');
    expect(day.quotes).toEqual({});
    expect(day.previous[REIT]).toEqual({ value: 68629.36, date: '2026-07-25' });
  });

  it('lists the body’s keys exactly, as the published example does', async () => {
    const keys = ['date', 'quotes', 'previous', 'savedAt'];
    expect(Object.keys(await dayOf('2026-07-27'))).toEqual(keys);
    const document = JSON.parse(
      readFileSync(new URL('../../docs/reference/openapi.json', import.meta.url), 'utf8'),
    );
    const example =
      document.paths['/view/day'].get.responses['200'].content['application/json'].examples.day
        .value;
    expect(Object.keys(example)).toEqual(keys);
  });
});

// Each request's tag is its own representation's: a client keeping one tag per route would otherwise
// be answered 304 for a period or a page it never stored.
describe('each parameterized read tags its own representation', () => {
  const tagOn = async (e: ApiEvent, d = deps()) => {
    const res = (await view(d, e)) as ApiResult;
    expect(res.statusCode).toBe(200);
    return res.headers.etag;
  };
  const SIBLINGS = [SERIES_ROUTE, BALANCES_ROUTE, DAY_ROUTE, QUOTES_ROUTE];

  it('gives every route, period, page and day a tag of its own', async () => {
    const tags: string[] = [];
    for (const e of [
      on(ROUTE),
      on(SERIES_ROUTE, { period: 'all' }),
      on(SERIES_ROUTE, { period: '1m' }),
      on(BALANCES_ROUTE, { page: '0' }),
      on(BALANCES_ROUTE, { page: '1' }),
      on(DAY_ROUTE, { date: '2026-07-26' }),
      on(DAY_ROUTE, { date: '2026-07-27' }),
      on(QUOTES_ROUTE),
    ]) {
      tags.push(await tagOn(e));
    }
    expect(new Set(tags).size).toBe(tags.length);
  });

  it('tags one day alike', async () => {
    const date = '2026-07-26';
    expect(await tagOn(on(DAY_ROUTE, { date }))).toBe(await tagOn(on(DAY_ROUTE, { date })));
  });

  // The 304 a client of one day would otherwise get for another, the body being the other's.
  it('answers one day’s tag in full on another day', async () => {
    const etag = await tagOn(on(DAY_ROUTE, { date: '2026-07-26' }));
    const res = await view(
      deps(),
      on(DAY_ROUTE, { date: '2026-07-27' }, { 'if-none-match': etag }),
    );
    expect(res.statusCode).toBe(200);
  });

  it('tags the first page alike, named or not', async () => {
    expect(await tagOn(on(BALANCES_ROUTE, null))).toBe(
      await tagOn(on(BALANCES_ROUTE, { page: '0' })),
    );
  });

  it.each(SIBLINGS)('%s sends a weak tag, GET /view’s policy and its derivation', async (route) => {
    const res = (await view(deps(), on(route))) as ApiResult;
    expect(res.statusCode).toBe(200);
    expect(res.headers).toEqual({
      'content-type': 'application/json',
      etag: expect.stringMatching(/^W\/"[A-Za-z0-9_-]+"$/),
      'cache-control': 'private, no-cache',
      'derivation-id': 'derivation-a',
    });
  });

  it.each(SIBLINGS)('%s answers its own tag 304', async (route) => {
    const etag = await tagOn(on(route));
    const res = (await view(
      deps(),
      on(route, undefined, { 'if-none-match': etag }),
    )) as EmptyResult;
    expect(res).toEqual({
      statusCode: 304,
      headers: { etag, 'cache-control': 'private, no-cache' },
    });
  });

  // Only GET /view is coded (*Cloud target*): asked for a coding, the siblings answer plain and
  // name no Vary.
  it.each(SIBLINGS)('%s answers plain whatever the request accepts', async (route) => {
    const res = (await view(
      deps(),
      on(route, undefined, { 'accept-encoding': 'br, gzip' }),
    )) as ApiResult;
    expect(res.statusCode).toBe(200);
    expect(Object.keys(res.headers).sort()).toEqual([
      'cache-control',
      'content-type',
      'derivation-id',
      'etag',
    ]);
    expect(res).not.toHaveProperty('isBase64Encoded');
    expect(JSON.parse(res.body)).toBeTypeOf('object');
  });

  it.each(SIBLINGS)('%s answers GET /view’s tag in full', async (route) => {
    const res = await view(deps(), on(route, undefined, { 'if-none-match': await tagOf() }));
    expect(res.statusCode).toBe(200);
  });

  // The rest of the read's inputs move it as they move GET /view's: one stands for them here.
  it.each(SIBLINGS)('%s moves with the stored version', async (route) => {
    const before = await tagOn(on(route));
    await db.query('UPDATE app_user SET data_version = data_version + 1 WHERE user_id = $1', [SUB]);
    expect(await tagOn(on(route))).not.toBe(before);
  });

  it.each(SIBLINGS)('%s fails If-Match with its own tag', async (route) => {
    const etag = await tagOn(on(route));
    const res = (await view(deps(), on(route, undefined, { 'if-match': etag }))) as ApiResult;
    expect([res.statusCode, res.body]).toEqual([412, '{"error":"precondition_failed"}']);
  });
});

describe('a period, page or date the route cannot read is refused by name', () => {
  const refused = (field: string, value?: string) => ({
    error: 'invalid_query',
    issues: [{ field, code: 'invalid', ...(value === undefined ? {} : { value }) }],
  });
  const answer = async (route: string, query: Record<string, string> | null, d = deps()) => {
    const res = (await view(d, on(route, query))) as ApiResult;
    return [res.statusCode, JSON.parse(res.body)];
  };

  // A stale tab is the known failure: a period retired from the list, or one never on it.
  it.each(['1y', 'ALL', '', '1m,3m', 'toString'])(
    'refuses the period %j rather than defaulting',
    async (period) => {
      expect(await answer(SERIES_ROUTE, { period })).toEqual([400, refused('period', period)]);
    },
  );

  it('refuses a series request naming no period', async () => {
    expect(await answer(SERIES_ROUTE, {})).toEqual([400, refused('period')]);
    expect(await answer(SERIES_ROUTE, null)).toEqual([400, refused('period')]);
  });

  it.each(['-1', '01', '+1', '1.0', '1e3', 'x', '', ' 1', '0,1', '9007199254740992'])(
    'refuses the page %j',
    async (page) => {
      expect(await answer(BALANCES_ROUTE, { page })).toEqual([400, refused('page', page)]);
    },
  );

  // A calendar date and nothing near it: a shape that rolls over (`Date` makes 30 February March), a
  // spelling other than yyyy-MM-dd, a time, or a list.
  it.each([
    '2026-02-30',
    '2026-13-01',
    '2026-7-28',
    '28.07.2026',
    '2026-07-28T00:00:00',
    'today',
    '',
    ' 2026-07-28',
    '+2026-07-28',
    '99999-01-01',
    '2026-07-28,2026-07-27',
  ])('refuses the date %j', async (date) => {
    expect(await answer(DAY_ROUTE, { date })).toEqual([400, refused('date', date)]);
  });

  it('refuses a day request naming no date', async () => {
    expect(await answer(DAY_ROUTE, {})).toEqual([400, refused('date')]);
    expect(await answer(DAY_ROUTE, null)).toEqual([400, refused('date')]);
  });

  // AIP-211: authorization is checked before the request is validated, so a caller the gate
  // refuses hears that, whatever the query says.
  it.each([
    [SERIES_ROUTE, { period: '1y' }],
    [BALANCES_ROUTE, { page: 'x' }],
    [DAY_ROUTE, { date: 'x' }],
  ])('%s answers a pending caller its 403 before a bad query', async (route, query) => {
    await db.query("UPDATE app_user SET status = 'pending', decided_at = NULL, decided_by = NULL");
    const res = (await view(deps(), on(route, query))) as ApiResult;
    expect([res.statusCode, res.body]).toEqual([403, '{"error":"pending"}']);
  });

  // Checked once the gate admits the caller: a malformed request costs no ledger, rate or archive.
  it('refuses before the ledger is read', async () => {
    const asked: string[] = [];
    const user = {
      query: (text: string, values?: unknown[]) => {
        asked.push(text);
        return db.query(text, values);
      },
    } as unknown as SqlClient;
    let rated = 0;
    const d = deps({
      user,
      rate: {
        served: async () => {
          rated += 1;
          return rate;
        },
      },
    });
    expect(await answer(SERIES_ROUTE, { period: '1y' }, d)).toEqual([400, refused('period', '1y')]);
    expect(await answer(BALANCES_ROUTE, { page: 'x' }, d)).toEqual([400, refused('page', 'x')]);
    expect(await answer(DAY_ROUTE, { date: 'x' }, d)).toEqual([400, refused('date', 'x')]);
    // The gate read the caller's row; nothing after it ran.
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.filter((text) => /READ ONLY/i.test(text))).toEqual([]);
    expect([rated, opened]).toEqual([0, 0]);
  });
});

// The store holds prices, never a day: a day no held position is priced on is no snapshot, so none
// ends a window. A delete and a restore are the writes that could leave one.
describe('a day that values nothing ends no window', () => {
  const REIT = LEDGER.assets[SEED_ASSETS.findIndex((a) => a.id === 'reit')].id;
  const writer = () => ({
    user: db as unknown as SqlClient,
    token: randomUUID,
    sleep: async () => {},
  });
  const lastOf = (days: string[]) => [...days].sort().at(-1)!;
  /** Each period's window end, and the strong tag a write's precondition names. */
  const read = async () => {
    const res = (await view(deps(), event())) as ApiResult;
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body) as ViewBody & { etag: string };
    return {
      ends: Object.fromEntries(PERIOD_OPTIONS.map((p) => [p, body.view.periods[p].window?.to])),
      etag: body.etag,
    };
  };
  const ending = (to: string) => Object.fromEntries(PERIOD_OPTIONS.map((p) => [p, to]));

  it('ends every window on the last day a remaining asset is priced, once the only asset priced on the latest day is deleted', async () => {
    // Unlinked, so no archive price lands on the latest day: the seed's 27.07 quotes reit alone.
    await db.query('UPDATE asset SET provider_kind = NULL, provider_ref = NULL');
    const latest = lastOf(LEDGER.userPrices.map((p) => p.asOf));
    const remaining = lastOf(
      LEDGER.userPrices.filter((p) => p.assetId !== REIT).map((p) => p.asOf),
    );
    expect(remaining < latest).toBe(true);
    const before = await read();
    expect(before.ends).toEqual(ending(latest));

    const res = await mutations(writer(), {
      routeKey: MUTATIONS_ROUTE,
      headers: { 'idempotency-key': randomUUID(), 'if-match': before.etag },
      body: JSON.stringify({ ops: [{ op: 'asset.delete', id: REIT }] }),
      requestContext: event().requestContext,
    });
    expect(res.statusCode).toBe(200);

    expect((await read()).ends).toEqual(ending(remaining));
  });

  // A part naming a `snapshots` table is refused (`imports.test.ts`), so a file carries a day only as
  // prices. One of those that values nothing: a price of an asset the ledger holds none of.
  it('leaves every window where it was when the restored file prices a day only for an asset it holds none of', async () => {
    const latest = lastOf([...LEDGER.userPrices.map((p) => p.asOf), ...ARCHIVE.map(([d]) => d)]);
    expect(latest < TODAY).toBe(true);
    const before = await read();
    expect(before.ends).toEqual(ending(latest));
    const unheld = {
      ...LEDGER.assets.find((a) => a.id === REIT)!,
      id: randomUUID(),
      name: 'Never bought',
      firstPurchase: TODAY,
    };
    const plan = await importParts({
      assets: [...LEDGER.assets, unheld],
      transactions: LEDGER.transactions,
      prices: [...LEDGER.userPrices, { assetId: unheld.id, asOf: TODAY, price: 10 }],
    });
    if (!plan.ok) throw new Error(JSON.stringify(plan.issues));

    const requestContext = event().requestContext;
    const begun = (await imports(writer(), {
      routeKey: BEGIN_ROUTE,
      headers: {},
      body: JSON.stringify(plan.manifest),
      requestContext,
    })) as ApiResult;
    expect(begun.statusCode).toBe(201);
    const { id } = JSON.parse(begun.body) as { id: string };
    for (const part of plan.parts) {
      const staged = await imports(writer(), {
        routeKey: PART_ROUTE,
        pathParameters: { id, part: String(part.number) },
        headers: { 'content-digest': `sha-256=:${part.digest}:` },
        body: part.body,
        requestContext,
      });
      expect(staged.statusCode).toBe(200);
    }
    const committed = await imports(writer(), {
      routeKey: COMMIT_ROUTE,
      pathParameters: { id },
      headers: { 'if-match': before.etag },
      requestContext,
    });
    expect(committed.statusCode).toBe(200);
    const stored = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM user_price p JOIN app_user u ON u.dataset_id = p.dataset_id
        WHERE u.user_id = $1 AND p.as_of = $2`,
      [SUB, TODAY],
    );
    expect(stored.rows[0].n).toBe(1);

    const after = await read();
    expect(after.etag).not.toBe(before.etag);
    expect(after.ends).toEqual(before.ends);
  });
});

// The press on the quotes screen reads the archive here, never the provider (#844).
describe('GET /view/quotes answers today’s archived quotes for the linked refs', () => {
  const AT = `${TODAY}T05:00:00.000Z`;
  /** A row as the capture writes one: the rates and status repeated on every basis. */
  const quote = (
    asOf: string,
    ref: string,
    basis: string,
    price: number,
    { rate = 14.5 as number | null, status = 'active' as string | null, at = AT } = {},
  ) =>
    db.query(
      `INSERT INTO price_observation (as_of, instrument_ref, basis, source, price, observed_at,
                                      parser_version, return_rate_buy, return_rate_sell, status)
       VALUES ($1, $2, $3, 'inzhur', $4, $5, '2', $6, $6, $7)`,
      [asOf, ref, basis, price, at, rate, status],
    );
  type Quotes = {
    date: string;
    entries: Record<string, unknown>[];
    earlier: Record<string, unknown>[];
  };

  it('answers each linked ref’s quote of the day in the feed’s shape, a bond with its terms', async () => {
    await linkBond();
    await quote(TODAY, BOND_REF, 'sell', 1032.46);
    await quote(TODAY, BOND_REF, 'buy', 1032.46);
    await quote(TODAY, ENERGY_REF, 'sell', 10.4, { rate: null, status: null });
    await terms(TODAY, BOND_REF, PAYMENT_DATES);
    const body = await bodyOf<Quotes>(on(QUOTES_ROUTE));
    expect(body).toEqual({
      date: TODAY,
      entries: [
        {
          kind: 'bond',
          ref: BOND_REF,
          sellUAH: 1032.46,
          buyUAH: 1032.46,
          paymentSchedule: PAYMENT_DATES.map((date) => ({ date, amount: 39.46 })),
          returnRates: { buy: 14.5, sell: 14.5 },
          status: 'active',
          observedAt: AT,
        },
        { kind: 'fund', ref: ENERGY_REF, sellUAH: 10.4, paymentSchedule: [], observedAt: AT },
      ],
      earlier: [],
    });
  });

  // `ARCHIVE`'s two days stand before today.
  it('answers a ref with no quote today by its latest earlier one and that day', async () => {
    const body = await bodyOf<Quotes>(on(QUOTES_ROUTE));
    expect(body).toEqual({
      date: TODAY,
      entries: [],
      earlier: [{ kind: 'fund', ref: ENERGY_REF, sellUAH: 10.35, asOf: '2026-07-27' }],
    });
  });

  it('reads a linked asset whatever its transactions', async () => {
    const early = '2026-01-01';
    await quote(early, ENERGY_REF, 'sell', 9.9);
    const body = await bodyOf<Quotes>(
      on(QUOTES_ROUTE),
      deps({ now: () => Date.parse(`${early}T09:00:00Z`) }),
    );
    expect(body.entries.map((e) => [e.ref, e.sellUAH])).toEqual([[ENERGY_REF, 9.9]]);
    expect([opened, ended]).toEqual([1, 1]);
  });

  it('answers a ledger that links nothing with nothing, and opens no archive', async () => {
    await db.query('UPDATE asset SET provider_kind = NULL, provider_ref = NULL');
    expect(await bodyOf<Quotes>(on(QUOTES_ROUTE))).toEqual({
      date: TODAY,
      entries: [],
      earlier: [],
    });
    expect(opened).toBe(0);
  });

  // A check rewrites a revised row in place; a tag built from the price alone would answer 304.
  // The observation time is left as it was, so the rate and the status move the tag alone; today's
  // price is in `/view`'s own digest too.
  it.each([
    ['its rate alone', `return_rate_sell = 14.4`],
    ['its status alone', `status = 'closed'`],
    ['its price', `price = 10.5`],
  ])('moves its tag when a check rewrites %s', async (_, set) => {
    await quote(TODAY, ENERGY_REF, 'sell', 10.4);
    const before = await tagOf(deps(), on(QUOTES_ROUTE));
    await db.query(`UPDATE price_observation SET ${set} WHERE as_of = $1 AND instrument_ref = $2`, [
      TODAY,
      ENERGY_REF,
    ]);
    const res = await view(deps(), on(QUOTES_ROUTE, null, { 'if-none-match': before }));
    expect(res.statusCode).toBe(200);
  });

  it('leaves GET /view’s tag as it was', async () => {
    await quote(TODAY, ENERGY_REF, 'sell', 10.4);
    const before = await tagOf();
    await db.query(`UPDATE price_observation SET status = 'closed' WHERE as_of = $1`, [TODAY]);
    expect(await tagOf()).toBe(before);
  });
});

proveRouteContract({ declared: RESPONSES, observed, minimum: 30 });
