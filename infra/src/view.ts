// `GET /view`, `buildView` for six periods, the day's rate and the rows the editors read, and its
// siblings, the yield curve and the Balances table, too wide to send whole, the quotes of a day other
// than the caller's, and the archive's quotes of the caller's day that the quotes screen's press
// fills from: one gate and one read (*Cloud target*). The account's settings ride `GET /me`.
//
// The tag is WEAK, a wall-clock day being an input (RFC 9110 §8.8.3), so no `If-Match` accepts it;
// COMPOSED, since under `no-cache` a body hash would rebuild the body to answer a 304.
import { createHash } from 'node:crypto';

import { priceRowSchema } from '@quirenote/core/backup/json';
import { kyivDateIso } from '@quirenote/core/dates';
import { PERIOD_OPTIONS, type PeriodOption } from '@quirenote/core/period';
import {
  archiveSpan,
  balancesBody,
  dayBody,
  linkedRefs,
  quotesBody,
  seriesBody,
  viewBody,
  type ServedRows,
} from '@quirenote/core/view/serve';

import {
  FORBIDDEN,
  NO_APPLICATION,
  PENDING,
  REJECTED,
  SCHEDULED,
  TERMS,
  authorize,
  userOnly,
} from './authorize';
import { connect, connectAsArchiveReader } from './dsql';
import {
  INTERNAL,
  PRECONDITION_FAILED,
  type ApiEvent,
  type ApiResult,
  type Declared,
  type EmptyResult,
  bodiless,
  codingOf,
  derived,
  encoded,
  headerValues,
  notModified,
  respond,
  strongMatch,
  weakMatch,
} from './http';
import { dataTag, readLedger } from './ledger';
import { loggable } from './log';
import type { SqlClient } from './migrate';
import { createOfficialRate, type StoredRate } from './official-rate';
import { readPaymentDates, readQuotes, readSellObservations } from './sell-observations';

export const ROUTE = 'GET /view';
export const SERIES_ROUTE = 'GET /view/series';
export const BALANCES_ROUTE = 'GET /view/balances';
export const DAY_ROUTE = 'GET /view/day';
export const QUOTES_ROUTE = 'GET /view/quotes';

/** Stored by the browser alone, and revalidated on every use. Not `must-revalidate`, which binds
 *  only a stale response and lets a shared cache reuse one sent with `Authorization` (RFC 9111
 *  §5.2.2.2). */
const CACHE_POLICY = 'private, no-cache';
/** `/view`'s 200 is coded by the request's `Accept-Encoding`, so a cache keys on it (RFC 9110
 *  §12.5.5). The siblings go plain and name no `Vary`. */
const VARY = 'accept-encoding';

/** What a script on another origin may read, the import's begin naming what it made: none is
 *  CORS-safelisted, and with credentials `*` names a header `*`. The template is held to this. */
export const EXPOSED = ['derivation-id', 'etag', 'location'] as const;

const VIEWED = derived({
  statusCode: 200,
  name: 'view',
  headers: ['etag', 'cache-control', 'derivation-id', 'vary'],
  example: {
    view: '<buildView: every screen, the windowed ones for each of the six periods>',
    fx: { rate: 41.4983, date: '2026-10-06' },
    assets: ['<every asset>'],
    transactions: ['<every transaction, rows dated after today included>'],
    today: {
      date: '2026-10-06',
      quotes: { '<asset id>': 1245.8 },
      previous: { '<asset id>': { value: 1241.3, date: '2026-10-05' } },
      savedAt: '2026-10-06T08:15:00',
    },
    deleteCounts: { '<asset id>': { transactions: 3, quoteDays: 174 } },
    etag: '"<digest of the account and its data_version>"',
  },
});
const SERIES = derived({
  statusCode: 200,
  name: 'series',
  headers: ['etag', 'cache-control', 'derivation-id'],
  example: { period: '3m', series: [{ date: '2026-10-06', '<asset id>': 4.21 }] },
});
const BALANCES = derived({
  statusCode: 200,
  name: 'balances',
  headers: ['etag', 'cache-control', 'derivation-id'],
  example: {
    assets: ['<asset id>'],
    rows: [
      {
        date: '2026-10-06',
        cells: [{ status: 'value', amount: 15846.3 }],
        cash: 7.75,
        total: 15854.05,
      },
    ],
    page: 0,
    total: 174,
    next: 1,
  },
});
const DAY = derived({
  statusCode: 200,
  name: 'day',
  headers: ['etag', 'cache-control', 'derivation-id'],
  example: {
    date: '2026-10-05',
    quotes: { '<asset id>': 1245.8 },
    previous: { '<asset id>': { value: 1241.3, date: '2026-10-04' } },
    savedAt: '2026-10-06T08:15:00',
  },
});
const QUOTES = derived({
  statusCode: 200,
  name: 'quotes',
  headers: ['etag', 'cache-control', 'derivation-id'],
  example: {
    date: '2026-12-02',
    entries: [
      {
        kind: 'bond',
        ref: 'UA4000238976',
        sellUAH: 1032.46,
        buyUAH: 1032.46,
        maturity: '2027-03-24',
        paymentSchedule: [{ date: '2027-03-24', amount: 1078.4 }],
        returnRates: { buy: 14.5, sell: 14.5 },
        status: 'active',
        observedAt: '2026-12-02T08:00:00.000Z',
      },
    ],
    earlier: [{ kind: 'fund', ref: 'inzhur-reit', sellUAH: 11.0288, asOf: '2026-12-01' }],
  },
});
/** RFC 9110 §15.4.5: the validator, the cache policy and the `Vary` a 200 would carry, and no
 *  body — the siblings' 200 names no `Vary`, so theirs is the first. */
const UNCHANGED = bodiless({ name: 'not_modified', headers: ['etag', 'cache-control'] });
const UNCHANGED_VIEW = bodiless({
  name: 'not_modified',
  headers: ['etag', 'cache-control', 'vary'],
});
/** A `period` or `page` the route cannot read, by name: a stale tab's retired period is the known one. */
const INVALID_QUERY = derived({
  statusCode: 400,
  name: 'invalid_query',
  headers: [],
  example: { error: 'invalid_query', issues: [{ field: 'period', code: 'invalid', value: '1y' }] },
});
/** The same answer to a `date` the route cannot read, its example naming the field. */
const INVALID_DATE = derived({
  statusCode: 400,
  name: 'invalid_query',
  headers: [],
  example: {
    error: 'invalid_query',
    issues: [{ field: 'date', code: 'invalid', value: '2026-02-30' }],
  },
});

/** What the route can answer, and the only list of it — `openapi.ts` builds the document from here,
 *  and `view.test.ts` proves it against what the route really answers. */
const READ = [
  PENDING,
  REJECTED,
  NO_APPLICATION,
  FORBIDDEN,
  TERMS,
  SCHEDULED,
  PRECONDITION_FAILED,
  INTERNAL,
] as const;
export const RESPONSES: Record<string, readonly (ApiResult | Declared)[]> = {
  [ROUTE]: [VIEWED, UNCHANGED_VIEW, ...READ],
  [SERIES_ROUTE]: [SERIES, UNCHANGED, INVALID_QUERY, ...READ],
  [BALANCES_ROUTE]: [BALANCES, UNCHANGED, INVALID_QUERY, ...READ],
  [DAY_ROUTE]: [DAY, UNCHANGED, INVALID_DATE, ...READ],
  [QUOTES_ROUTE]: [QUOTES, UNCHANGED, ...READ],
};

type Parameter = {
  name: string;
  in: 'header' | 'query';
  required: boolean;
  description?: string;
  schema: {
    type: string;
    format?: string;
    enum?: readonly string[];
    minimum?: number;
    maximum?: number;
  };
};
/** The two preconditions a request may carry: neither is required. */
const PRECONDITIONS: Parameter[] = [
  { name: 'If-None-Match', in: 'header', required: false, schema: { type: 'string' } },
  { name: 'If-Match', in: 'header', required: false, schema: { type: 'string' } },
];
/** What each route's request may carry, for the document. */
export const PARAMETERS: Record<string, Parameter[]> = {
  [ROUTE]: [
    ...PRECONDITIONS,
    {
      name: 'Accept-Encoding',
      in: 'header',
      required: false,
      description: 'br, else gzip, codes the 200; neither, or none sent, answers it plain.',
      schema: { type: 'string' },
    },
  ],
  [SERIES_ROUTE]: [
    {
      name: 'period',
      in: 'query',
      required: true,
      schema: { type: 'string', enum: PERIOD_OPTIONS },
    },
    ...PRECONDITIONS,
  ],
  [BALANCES_ROUTE]: [
    {
      name: 'page',
      in: 'query',
      required: false,
      // An integer schema carries no pattern, so the one spelling `pageOf` takes is stated here.
      description: 'Digits with no sign or leading zero; none is the first page.',
      schema: { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER },
    },
    ...PRECONDITIONS,
  ],
  [DAY_ROUTE]: [
    {
      name: 'date',
      in: 'query',
      required: true,
      description: 'A calendar date, yyyy-MM-dd.',
      schema: { type: 'string', format: 'date' },
    },
    ...PRECONDITIONS,
  ],
  // The caller's day, as `/view`'s is: no query.
  [QUOTES_ROUTE]: [...PRECONDITIONS],
};

const refused = (
  field: string,
  value: string | undefined,
  answer: typeof INVALID_QUERY = INVALID_QUERY,
): ApiResult =>
  respond(
    answer,
    {},
    JSON.stringify({
      error: 'invalid_query',
      issues: [{ field, code: 'invalid', ...(value === undefined ? {} : { value }) }],
    }),
  );

/** Required and from core's list: a period no longer on it is refused, never read as another. */
const periodOf = (event: ApiEvent): PeriodOption | ApiResult => {
  const value = event.queryStringParameters?.period;
  return PERIOD_OPTIONS.find((p) => p === value) ?? refused('period', value);
};

/** One spelling per page — digits, no sign, no leading zero — so one page has one URL. */
const PAGE = /^(0|[1-9][0-9]*)$/;
/** The first page when none is named, as AIP-158 reads a request with no token. */
const pageOf = (event: ApiEvent): number | ApiResult => {
  const value = event.queryStringParameters?.page;
  if (value === undefined) return 0;
  const page = Number(value);
  return PAGE.test(value) && Number.isSafeInteger(page) ? page : refused('page', value);
};

/** Required, and a calendar date by the door a snapshot is written through, so the day asked for is
 *  one the quotes screen could have saved and `2026-02-30` is refused rather than rolled into March. */
const DATE = priceRowSchema.shape.asOf;
const dateOf = (event: ApiEvent): string | ApiResult => {
  const value = event.queryStringParameters?.date;
  const date = DATE.safeParse(value);
  return date.success ? date.data : refused('date', value, INVALID_DATE);
};

type ArchiveClient = SqlClient & { end(): Promise<void> };

export interface ViewDeps {
  user: SqlClient;
  /** Opened only for a ledger with something to read there, and closed by `view`. */
  archive: () => Promise<ArchiveClient>;
  rate: { served(client: SqlClient, today: string): Promise<StoredRate | undefined> };
  now: () => number;
  derivationId: string;
}

/** The build's identifier, read here rather than at module scope: `pnpm openapi` imports this
 *  module with no define. */
export const derivationId = (): string => __DERIVATION_ID__;

async function readArchive(
  deps: ViewDeps,
  span: ReturnType<typeof archiveSpan>,
  quoted: { refs: string[]; today: string } | undefined,
) {
  const client = await deps.archive();
  try {
    // In turn, on one connection. The span's funds find no terms: the capture writes none for one.
    const sell = span && (await readSellObservations(client, span.refs, span.from, span.to));
    const terms = span && (await readPaymentDates(client, span.refs, span.from, span.to));
    const quotes = quoted && (await readQuotes(client, quoted.refs, quoted.today));
    return {
      rows: sell?.rows ?? [],
      digest: sell?.digest ?? null,
      dates: terms?.rows ?? [],
      datesDigest: terms?.digest ?? null,
      quotes: quotes?.quotes,
      quotesDigest: quotes?.digest,
    };
  } finally {
    await client
      .end()
      .catch((err: unknown) => console.error('view archive disconnect failed', err));
  }
}

/** Sound only while its inputs are complete. The caller is one: every `data_version` starts at 0,
 *  and a cache may revalidate a response it cannot choose (RFC 9111 §4.3.1). */
const tagOf = (inputs: readonly unknown[]): string =>
  `W/"${createHash('sha256').update(JSON.stringify(inputs), 'utf8').digest('base64url')}"`;

type Headers = { etag: string; 'cache-control': string; 'derivation-id': string };
/** A route's part of the read: what joins the tag, so no period, page or day validates another,
 *  its 304 to a matching tag, and its 200 from the rows read, the rate served and the write's
 *  strong tag. */
type Route = {
  variant: readonly unknown[];
  /** Reads the archive's quotes of the caller's day for every linked ref, traded or not. */
  quotes?: true;
  unchanged: (etag: string) => EmptyResult;
  answer: (
    rows: ServedRows,
    fx: StoredRate | undefined,
    writeTag: string,
    headers: Headers,
  ) => ApiResult;
};
const unchanged = (etag: string) => notModified(UNCHANGED, { etag, 'cache-control': CACHE_POLICY });

export async function view(deps: ViewDeps, event: ApiEvent): Promise<ApiResult | EmptyResult> {
  switch (event.routeKey) {
    case ROUTE:
      return read(deps, event, () => ({
        variant: [],
        unchanged: (etag) =>
          notModified(UNCHANGED_VIEW, { etag, 'cache-control': CACHE_POLICY, vary: VARY }),
        answer: (rows, fx, writeTag, headers) => {
          const plain = respond(
            VIEWED,
            { ...headers, vary: VARY },
            // The strong tag a write sends back, beside this read's weak one (*Cloud target*).
            JSON.stringify({ ...viewBody({ ...rows, fx }), etag: writeTag }),
          );
          // Coded in the handler: the HTTP API compresses nothing, and no proxy sits in front.
          const coding = codingOf(event);
          return coding === undefined ? plain : encoded(plain, coding);
        },
      }));
    case SERIES_ROUTE:
      return read(deps, event, () => {
        const period = periodOf(event);
        return typeof period === 'object'
          ? period
          : {
              variant: [SERIES_ROUTE, period],
              unchanged,
              answer: (rows, _fx, _version, headers) =>
                respond(SERIES, headers, JSON.stringify(seriesBody(rows, period))),
            };
      });
    case BALANCES_ROUTE:
      return read(deps, event, () => {
        const page = pageOf(event);
        return typeof page === 'object'
          ? page
          : {
              variant: [BALANCES_ROUTE, page],
              unchanged,
              answer: (rows, _fx, _version, headers) =>
                respond(BALANCES, headers, JSON.stringify(balancesBody(rows, page))),
            };
      });
    case DAY_ROUTE:
      return read(deps, event, () => {
        const date = dateOf(event);
        return typeof date === 'object'
          ? date
          : {
              variant: [DAY_ROUTE, date],
              unchanged,
              answer: (rows, _fx, _version, headers) =>
                respond(DAY, headers, JSON.stringify(dayBody(rows, date))),
            };
      });
    case QUOTES_ROUTE:
      return read(deps, event, () => ({
        variant: [QUOTES_ROUTE],
        quotes: true,
        unchanged,
        answer: (rows, _fx, _version, headers) =>
          respond(QUOTES, headers, JSON.stringify(quotesBody(rows))),
      }));
    default:
      console.error('view answered a route it does not serve', event.routeKey);
      return INTERNAL;
  }
}

/** The read the five routes share, each precondition answered before the route builds its body.
 *  The route's query is checked once the gate admits the caller (AIP-211), before the ledger. */
async function read(
  deps: ViewDeps,
  event: ApiEvent,
  routeOf: () => Route | ApiResult,
): Promise<ApiResult | EmptyResult> {
  // THE WHOLE BODY IS INSIDE THE CATCH, THE GATE INCLUDED, as `approve.ts` says why.
  try {
    const gate = userOnly(await authorize(deps.user, event));
    if ('refusal' in gate) return gate.refusal;
    const route = routeOf();
    if ('statusCode' in route) return route;

    const today = kyivDateIso(new Date(deps.now()));
    const ledger = await readLedger(deps.user, gate.caller.userId);
    const span = archiveSpan(ledger.assets, ledger.transactions, today);
    const refs = route.quotes ? linkedRefs(ledger.assets) : [];
    const quoted = refs.length > 0 ? { refs, today } : undefined;
    // Settled, not raced: the user connection ends once this answers, and a missing rate is being
    // stored on it.
    const [rated, archived] = await Promise.allSettled([
      deps.rate.served(deps.user, today),
      span === undefined && quoted === undefined ? undefined : readArchive(deps, span, quoted),
    ]);
    if (rated.status === 'rejected') {
      if (archived.status === 'rejected') {
        console.error('view archive read failed', loggable(archived.reason));
      }
      throw rated.reason;
    }
    if (archived.status === 'rejected') throw archived.reason;
    const [fx, archive] = [rated.value, archived.value];
    // The write's strong tag, which /view's body carries: a change to how it is built must move
    // the read's validator, or a 304 hands back a tag no write matches.
    const writeTag = dataTag(gate.caller.userId, ledger.dataVersion);
    const etag = tagOf([
      gate.caller.userId,
      writeTag,
      archive?.digest ?? null,
      archive?.datesDigest ?? null,
      fx?.rate ?? null,
      fx?.date ?? null,
      today,
      deps.derivationId,
      ...route.variant,
      // Only where read, so every other route's tag stays as it was.
      ...(archive?.quotesDigest === undefined ? [] : [archive.quotesDigest]),
    ]);

    // RFC 9110 §13.2.2's order, If-Match first, each only once the answer would otherwise be a 200.
    const ifMatch = headerValues(event, 'if-match');
    if (ifMatch.length > 0 && !strongMatch(ifMatch, etag)) return PRECONDITION_FAILED;
    if (weakMatch(headerValues(event, 'if-none-match'), etag)) return route.unchanged(etag);

    const rows: ServedRows = {
      assets: ledger.assets,
      transactions: ledger.transactions,
      userPrices: ledger.userPrices,
      archiveRows: archive?.rows ?? [],
      paymentDates: archive?.dates ?? [],
      today,
      ...(archive?.quotes === undefined ? {} : { quotes: archive.quotes }),
    };
    return route.answer(rows, fx, writeTag, {
      etag,
      'cache-control': CACHE_POLICY,
      'derivation-id': deps.derivationId,
    });
  } catch (err) {
    // LOGGED, NOT RETURNED. An archive refusal has logged its own metric line already.
    console.error('view failed', loggable(err));
    return INTERNAL;
  }
}

// ONE READER PER EXECUTION ENVIRONMENT: NBU failing costs one slow fetch per environment every five
// minutes, not one per request.
const officialRate = createOfficialRate();

export async function handler(event: ApiEvent): Promise<ApiResult | EmptyResult> {
  const user = await connect().catch((err: unknown) => {
    console.error('view connect failed', err);
    return undefined;
  });
  if (user === undefined) return INTERNAL;

  try {
    return await view(
      {
        user,
        archive: connectAsArchiveReader,
        rate: officialRate,
        now: Date.now,
        derivationId: derivationId(),
      },
      event,
    );
  } finally {
    await user.end().catch((err: unknown) => console.error('view disconnect failed', err));
  }
}
