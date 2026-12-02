// The Inzhur half of `handler`, on PGlite with the cluster connection replaced: what a capture
// records and what `observe` derives from it, across the feed era and the offer page's, and
// where `importFundHistory` finds each fund's price file.
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gunzipSync, gzipSync } from 'node:zlib';

import type { PGlite } from '@electric-sql/pglite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { freshDb } from './__fixtures__/pglite';
import { fundHistoryParts, zipOf } from './__fixtures__/xlsx';
import { handler } from './capture';
import { connect } from './dsql';

vi.mock('./dsql', () => ({ connect: vi.fn() }));

const FEED = readFileSync(
  new URL('../../packages/core/src/inzhur/__fixtures__/assets-2026-09-24.json', import.meta.url),
  'utf8',
);
const PAGE = readFileSync(
  new URL(
    '../../packages/core/src/inzhur/__fixtures__/offer-ovdp-2026-09-24.html',
    import.meta.url,
  ),
  'utf8',
);
// The schedules' zone entry in another island, and a matured bond listed at zero.
const MOVED = readFileSync(
  new URL(
    '../../packages/core/src/inzhur/__fixtures__/offer-ovdp-2026-11-06.html',
    import.meta.url,
  ),
  'utf8',
);

/** The page without one element, counted first so a pattern that matched nothing cannot pass. */
function without(pattern: RegExp): string {
  expect(PAGE.match(new RegExp(pattern.source, 'g'))).toHaveLength(1);
  return PAGE.replace(pattern, '');
}

let db: PGlite;

// `ensureSchema` builds its indexes `ASYNC`, a DSQL verb PGlite refuses; the rest is the engine's.
beforeEach(async () => {
  db = await freshDb();
  vi.mocked(connect).mockResolvedValue({
    query: (text: string, values?: unknown[]) =>
      db.query(text.replace(/\bINDEX\s+ASYNC\b/i, 'INDEX'), values),
    end: async () => {},
  } as unknown as Awaited<ReturnType<typeof connect>>);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

const servers: Server[] = [];

afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});

/** A provider serving `body` at `/offer/ovdp` and a 404 for its robots.txt, which RFC 9309 reads
 *  as "any resource may be accessed". */
async function provider(body: string): Promise<string> {
  const server = createServer((req, res) => {
    if (req.url === '/offer/ovdp') res.writeHead(200, { 'content-type': 'text/html' }).end(body);
    else res.writeHead(404).end();
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/offer/ovdp`;
}

/** The schema, from `ensureSchema` itself: an observe over an empty archive derives nothing. */
const schema = () =>
  handler({ observe: { source: 'inzhur', from: '2026-09-01', to: '2026-09-01' } });

const store = (source: string, asOf: string, body: string, parserVersion: string) =>
  db.query(
    `INSERT INTO price_capture (id, requested_at, as_of, source, ok, http_status, payload_gzip,
                                payload_bytes, payload_sha256, parser_version)
     VALUES ($1, now(), $2, $3, true, 200, $4, $5, '', $6)`,
    [
      randomUUID(),
      asOf,
      source,
      gzipSync(Buffer.from(body, 'utf8')),
      Buffer.byteLength(body, 'utf8'),
      parserVersion,
    ],
  );

describe('observe reads each stored payload by the parser that wrote it', () => {
  it('derives the feed era and the offer page to the same observations and terms', async () => {
    await schema();
    await store('inzhur', '2026-09-24', FEED, '1');
    await store('inzhur', '2026-09-25', PAGE, '2');

    const result = await handler({
      observe: { source: 'inzhur', from: '2026-09-24', to: '2026-09-25' },
    });
    expect(result).toMatchObject({ dates: 2, skipped: 5, termsRefused: 0 });

    const observed = async (asOf: string) =>
      (
        await db.query<{ row: string }>(
          `SELECT concat_ws(' ', instrument_ref, basis, price::text, return_rate_buy::text,
                            return_rate_sell::text, status) AS row
             FROM price_observation WHERE as_of = $1 ORDER BY 1`,
          [asOf],
        )
      ).rows.map((r) => r.row);
    const feedDay = await observed('2026-09-24');
    const pageDay = await observed('2026-09-25');
    expect(feedDay.length).toBeGreaterThan(0);
    // The page's superset is the five bonds that matured before the feed dropped them.
    const matured = /^(UA4000228449|UA4000228910|UA4000230635|UA4000231187|UA40002312K7) /;
    expect(pageDay.filter((r) => !matured.test(r))).toEqual(feedDay);

    const terms = async (asOf: string) =>
      (
        await db.query<{ ref: string; terms_sha256: string }>(
          `SELECT ref, terms_sha256 FROM bond_terms WHERE as_of = $1 ORDER BY ref`,
          [asOf],
        )
      ).rows;
    const feedTerms = await terms('2026-09-24');
    expect(feedTerms).toHaveLength(34);
    const pageTerms = new Map((await terms('2026-09-25')).map((t) => [t.ref, t.terms_sha256]));
    for (const t of feedTerms) expect(pageTerms.get(t.ref), t.ref).toBe(t.terms_sha256);
  });

  it('refuses a payload whose parser version it does not know', async () => {
    await schema();
    await store('inzhur', '2026-09-25', PAGE, '9');
    await expect(
      handler({ observe: { source: 'inzhur', from: '2026-09-25', to: '2026-09-25' } }),
    ).rejects.toThrow('unknown inzhur parser_version: 9');
  });
});

const AS_OF = '2026-09-25';

async function captureOf(body: string) {
  await schema();
  // NBU settled for the day, so the run asks only the provider under test.
  await store('nbu_fv', AS_OF, '', '1');
  vi.stubEnv('FEED_URL', await provider(body));
  const raised = await handler({ asOf: AS_OF }).catch((err: unknown) => err);
  const { rows } = await db.query<{
    ok: boolean;
    error: string | null;
    payload_bytes: number;
    parser_version: string;
    skipped_refs: string | null;
  }>(
    `SELECT ok, error, payload_bytes, parser_version, skipped_refs
       FROM price_capture WHERE source = 'inzhur' AND as_of = $1`,
    [AS_OF],
  );
  return { raised, rows };
}

describe('a capture of the page once its schedules moved island', () => {
  it('records no error, writes every bond’s terms, and names the bond listed at zero', async () => {
    const { raised, rows } = await captureOf(MOVED);
    expect(raised).not.toBeInstanceOf(Error);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ ok: true, error: null, parser_version: '2' });
    expect(rows[0].skipped_refs).toBe('UA4000227490:no_price');

    const terms = await db.query<{ ref: string }>(
      `SELECT ref FROM bond_terms WHERE as_of = $1 ORDER BY ref`,
      [AS_OF],
    );
    expect(terms.rows).toHaveLength(27);
    expect(terms.rows.map((t) => t.ref)).not.toContain('UA4000227490');
    const zero = await db.query(`SELECT 1 FROM price_observation WHERE instrument_ref = $1`, [
      'UA4000227490',
    ]);
    expect(zero.rows).toEqual([]);
  });

  it('still names every bond when neither island carries the zone entry', async () => {
    const islands = /<astro-island\b[\s\S]*?<\/astro-island>/g;
    expect(MOVED.match(islands)).toHaveLength(2);
    const { rows } = await captureOf(MOVED.replace(islands, ''));
    expect(rows[0]).toMatchObject({ ok: false });
    expect(rows[0].error).toMatch(/^schedule absent: /);
    expect(rows[0].error?.split(',')).toHaveLength(27);
  });
});

describe('a capture of a page missing what it reads is a recorded failure', () => {
  it('names the bonds when the page carries no schedules, and keeps the page', async () => {
    const body = without(/<astro-island\b[\s\S]*?<\/astro-island>/);
    const { raised, rows } = await captureOf(body);
    expect(raised).toBeInstanceOf(Error);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      ok: false,
      payload_bytes: Buffer.byteLength(body, 'utf8'),
      parser_version: '2',
    });
    expect(rows[0].error).toMatch(/^schedule absent: /);
    expect(rows[0].error).toContain('UA4000238976');
    expect(rows[0].error?.split(',')).toHaveLength(39);
  });

  // The prices are intact, and a day nothing derives is a day no later run can fill.
  it('still derives that day’s prices, and writes no terms for it', async () => {
    await captureOf(without(/<astro-island\b[\s\S]*?<\/astro-island>/));
    const count = async (sql: string) =>
      Number((await db.query<{ n: string }>(sql, [AS_OF])).rows[0].n);
    expect(
      await count(
        `SELECT count(*)::text AS n FROM price_observation WHERE source = 'inzhur' AND as_of = $1`,
      ),
    ).toBeGreaterThan(0);
    expect(await count(`SELECT count(*)::text AS n FROM bond_terms WHERE as_of = $1`)).toBe(0);
  });

  it('fails a page without the catalogue rather than record an empty success', async () => {
    const body = without(/<script class="it-astro-state"[\s\S]*?<\/script>/);
    const { raised, rows } = await captureOf(body);
    expect(raised).toBeInstanceOf(Error);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      ok: false,
      error: 'feed parsed to zero entries',
      payload_bytes: Buffer.byteLength(body, 'utf8'),
    });
  });
});

describe('a check of a captured day rewrites the instruments the page revised, and only them', () => {
  const DAY = '2026-09-25';
  // Kyiv is UTC+3 in September.
  const AT_0100 = new Date('2026-09-24T22:00:00Z');
  const AT_1000 = new Date('2026-09-25T07:00:00Z');
  const REVISED_FROM = '1004.2,22.386646,{"buy":651,"sell":651},14.9';
  /** UA4000238976 revised by hand: its price and both its rates, which no other entry shares. */
  const REVISED = (() => {
    expect(PAGE.split(REVISED_FROM)).toHaveLength(2);
    return PAGE.replace(REVISED_FROM, '1005.5,22.386646,{"buy":651,"sell":651},14.5');
  })();

  const observations = async () =>
    (
      await db.query<{
        ref: string;
        basis: string;
        price: string;
        buy: string | null;
        sell: string | null;
        status: string | null;
        observed_at: string;
      }>(
        `SELECT instrument_ref AS ref, basis, price::text AS price, return_rate_buy::text AS buy,
                return_rate_sell::text AS sell, status, observed_at::text AS observed_at
           FROM price_observation WHERE source = 'inzhur' AND as_of = $1
          ORDER BY instrument_ref, basis`,
        [DAY],
      )
    ).rows;
  const journal = async () =>
    (
      await db.query<{ payload_sha256: string; payload_gzip: Uint8Array }>(
        `SELECT payload_sha256, payload_gzip FROM price_capture
          WHERE source = 'inzhur' AND as_of = $1 ORDER BY requested_at`,
        [DAY],
      )
    ).rows;

  /** The day captured from `PAGE` at 01:00 Kyiv, NBU settled, then the clock at 10:00. */
  async function capturedThenAt1000() {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(AT_0100);
    await schema();
    await store('nbu_fv', '2026-09-24', '', '1');
    vi.stubEnv('FEED_URL', await provider(PAGE));
    await handler({});
    vi.setSystemTime(AT_1000);
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  it('rewrites the revised bond’s rows for the day, at the check’s time, and no other row', async () => {
    await capturedThenAt1000();
    const before = await observations();
    expect(before.filter((r) => r.ref === 'UA4000238976').map((r) => r.basis)).toEqual([
      'buy',
      'sell',
    ]);

    vi.stubEnv('FEED_URL', await provider(REVISED));
    await handler({});

    const after = await observations();
    const at = (await db.query<{ t: string }>(`SELECT $1::timestamptz::text AS t`, [AT_1000]))
      .rows[0].t;
    expect(after.filter((r) => r.ref === 'UA4000238976')).toEqual(
      ['buy', 'sell'].map((basis) => ({
        ref: 'UA4000238976',
        basis,
        price: '1005.5',
        buy: '14.5',
        sell: '14.5',
        status: 'active',
        observed_at: at,
      })),
    );
    expect(after.filter((r) => r.ref !== 'UA4000238976')).toEqual(
      before.filter((r) => r.ref !== 'UA4000238976'),
    );
  });

  it('journals the revised page beside the 01:00 one, which stays as it was', async () => {
    await capturedThenAt1000();
    const [first] = await journal();

    vi.stubEnv('FEED_URL', await provider(REVISED));
    await handler({});

    const rows = await journal();
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual(first);
    expect(gunzipSync(rows[1].payload_gzip).toString('utf8')).toBe(REVISED);
  });

  // The page held still and the stored row moved, so each compared column is pinned on its own.
  it.each([
    ['its price', `price = price + 1`],
    ['its buy rate', `return_rate_buy = 13`],
    ['its sell rate', `return_rate_sell = 13`],
    ['its status', `status = 'closed'`],
    ['the row itself', null],
  ])('rewrites an instrument when %s differs from the page', async (_, set) => {
    await capturedThenAt1000();
    const before = await observations();
    const key = `source = 'inzhur' AND as_of = '${DAY}' AND instrument_ref = 'UA4000238976'
                 AND basis = 'sell'`;
    if (set === null) await db.query(`DELETE FROM price_observation WHERE ${key}`);
    else await db.query(`UPDATE price_observation SET ${set} WHERE ${key}`);

    await handler({});

    const at = (await db.query<{ t: string }>(`SELECT $1::timestamptz::text AS t`, [AT_1000]))
      .rows[0].t;
    expect(await observations()).toEqual(
      before.map((r) => (r.ref === 'UA4000238976' ? { ...r, observed_at: at } : r)),
    );
    expect(await journal()).toHaveLength(2);
  });

  it('writes neither rows nor the page when the rewrite fails part-way', async () => {
    await capturedThenAt1000();
    const before = await observations();
    // The second row fails, so the first is written inside the transaction before it.
    let upserts = 0;
    vi.mocked(connect).mockResolvedValue({
      query: (text: string, values?: unknown[]) => {
        if (/DO UPDATE SET\s+price/.test(text) && ++upserts === 2) {
          throw new Error('injected failure');
        }
        return db.query(text.replace(/\bINDEX\s+ASYNC\b/i, 'INDEX'), values);
      },
      end: async () => {},
    } as unknown as Awaited<ReturnType<typeof connect>>);
    vi.stubEnv('FEED_URL', await provider(REVISED));

    await expect(handler({})).resolves.toMatchObject({ check: { error: 'injected failure' } });

    expect(await observations()).toEqual(before);
    expect(await journal()).toHaveLength(1);
  });

  it('writes nothing when the page has not changed', async () => {
    await capturedThenAt1000();
    const before = await observations();

    await handler({});

    expect(await observations()).toEqual(before);
    expect(await journal()).toHaveLength(1);
  });

  it('writes nothing and raises nothing when the page cannot be read', async () => {
    await capturedThenAt1000();
    const before = await observations();
    vi.stubEnv('FEED_URL', `${(await provider(PAGE)).replace('/offer/ovdp', '/gone')}`);

    await expect(handler({})).resolves.toBeDefined();

    expect(await observations()).toEqual(before);
    expect(await journal()).toHaveLength(1);
    expect(vi.mocked(console.log).mock.calls.flat().join('\n')).toMatch(/"metric":"inzhurCheck"/);
  });
});

describe('importFundHistory reads each fund’s price file from its CMS document list', () => {
  const LIST = readFileSync(
    new URL('./__fixtures__/cms-category-19-2026-09-25.json', import.meta.url),
    'utf8',
  );
  const CZINA =
    'https://d2zk2gr3fhkmim.cloudfront.net/Inzhur_REIT_czina_06_07_2026_346a256fc9.xlsx';
  const API_ROBOTS = 'https://api.inzhur.reit/robots.txt';
  const CDN_ROBOTS = 'https://d2zk2gr3fhkmim.cloudfront.net/robots.txt';
  const LIST_19 = expect.stringMatching(
    /^https:\/\/api\.inzhur\.reit\/cms\/api\/general-document-categories\?filters\[id\]=19&/,
  );

  /** The provider's hosts with the network replaced: robots.txt a 404 on both, which RFC 9309
   *  reads as no rule, and category 19 answering `list`. Every URL asked is recorded, so "never
   *  fetched" is a count, not an inference. */
  function inzhur(list: string): string[] {
    const asked: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      asked.push(url);
      const at = new URL(url);
      if (
        `${at.origin}${at.pathname}` ===
          'https://api.inzhur.reit/cms/api/general-document-categories' &&
        at.searchParams.get('filters[id]') === '19'
      ) {
        return new Response(list, { headers: { 'content-type': 'application/json' } });
      }
      if (url === CZINA) return new Response(Buffer.from(zipOf(fundHistoryParts())));
      return new Response(null, { status: 404 });
    });
    return asked;
  }

  it('imports the price file the category lists, and asks for nothing else', async () => {
    const asked = inzhur(LIST);

    const result = await handler({ importFundHistory: { refs: ['inzhur-reit'] } });

    expect(result).toMatchObject({
      mode: 'importFundHistory',
      funds: [
        {
          ref: 'inzhur-reit',
          file: CZINA,
          rows: 9,
          written: 9,
          from: '2025-12-26',
          to: '2026-01-03',
        },
      ],
    });
    expect(asked).toEqual([API_ROBOTS, LIST_19, CDN_ROBOTS, CZINA]);
  });

  it('stops at an answer of another shape, naming the category, and fetches nothing after it', async () => {
    const asked = inzhur('{"data":[{"id":19,"title":"Inzhur REIT","documents":[]}]}');

    await expect(handler({ importFundHistory: {} })).rejects.toThrow(/category 19/);
    expect(asked).toEqual([API_ROBOTS, LIST_19]);
  });
});
