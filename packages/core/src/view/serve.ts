// What the reads answer, from the rows the server reads: here rather than in the handler, so the
// derivation identifier, a hash of this package, moves with every rule that shapes a body.
import { addDays } from '../dates';
import type { InzhurPayment, InzhurQuote } from '../inzhur/parse';
import { normalizeRef } from '../inzhur/ref';
import type { PeriodOption } from '../period';
import type { Asset, Transaction } from '../types';
import {
  carriedValuesOn,
  rebuildSnapshots,
  snapshotsOfPrices,
  type PriceRow,
  type PriceRows,
} from '../valuation';
import { buildBalanceRow, paginateSnapshots, type BalanceRow } from './balances';
import { buildView, ledgerAsOf, type View } from './build';
import type { ViewInput } from './input';
import { windowView } from './window';
import { cumulativeYieldSeriesIn, type YieldSeriesPoint } from './yield';

/** Wider than any gap between two of the archive's sell observations of one ref: a held day reads
 *  the latest observation at or before it, so the first one needs the row before it. */
export const ARCHIVE_LOOKBACK_DAYS = 7;

/** The archive rows a ledger needs: its linked refs, folded, over a window ending today. */
export interface ArchiveSpan {
  refs: string[];
  from: string;
  to: string;
}

/** One sell observation as the archive stores it; its ref is matched to assets here. */
export interface ArchiveRow {
  ref: string;
  asOf: string;
  price: number;
}

/** A bond's payment dates and schedule as the archive serves them; its ref is matched to assets
 *  here. `dates` is the schedule's dates each once; `schedule` keeps every entry, with its amount. */
export interface PaymentDatesRow {
  ref: string;
  dates: readonly string[];
  schedule: readonly InzhurPayment[];
}

/** The official rate, under the day it is for. */
export interface Fx {
  rate: number;
  date: string;
}

/** What the user recorded on one day, and each position's value before it: the quotes screen's
 *  prefill, its subline and baseline, and its last-saved stamp. */
export interface DayQuotes {
  date: string;
  /** Each asset's recorded ₴ quote that day. A position held none of that day has none. */
  quotes: Record<string, number>;
  /** Each position held on the day at the latest price strictly before it, either source, under
   *  that price's day: the capital's value of the day until anything is observed on it. */
  previous: Record<string, { value: number; date: string }>;
  /** The latest witness time of any price the user recorded, on any day. */
  savedAt: string | null;
}

/** What deleting an asset removes besides the asset: its transactions, and every day it has a
 *  stored price, whatever its position held that day. */
export interface DeleteCount {
  transactions: number;
  quoteDays: number;
}

/** `GET /view`'s body but for its `etag`: the figures, and the rows, the delete counts and the
 *  caller's day's facts the editors read. */
export interface ViewBody {
  view: View;
  fx: Fx | null;
  /** Every asset and every transaction, uncut: unlike the figures, a form reads the rows dated
   *  after the caller's day. */
  assets: Asset[];
  transactions: Transaction[];
  /** The caller's day as the quotes screen opens on it. */
  today: DayQuotes;
  deleteCounts: Record<string, DeleteCount>;
}

/** `GET /view/series`: the yield curve for one period, the one figure too wide to send for six. */
export interface SeriesBody {
  period: PeriodOption;
  series: YieldSeriesPoint[];
}

/** `GET /view/balances`: one page of the table. `cells` line up with `assets`, which names them. */
export interface BalancesBody {
  assets: string[];
  rows: BalanceRow[];
  page: number;
  total: number;
  next: number | null;
}

/** The rows the server reads, as each body takes them. */
export interface ServedRows {
  assets: Asset[];
  transactions: Transaction[];
  userPrices: PriceRow[];
  archiveRows: readonly ArchiveRow[];
  paymentDates: readonly PaymentDatesRow[];
  today: string;
  /** `GET /view/quotes`' own read, which no other body takes. */
  quotes?: ArchiveQuotes;
}

/** One archived observation of the day, as the quotes read returns it. */
export interface QuoteRow {
  ref: string;
  basis: string;
  price: number;
  returnRateBuy: number | null;
  returnRateSell: number | null;
  status: string | null;
  observedAt: string;
}

/** The archive's quotes for the linked refs: the day's rows, each bond's latest terms on or before
 *  it, and the latest earlier `sell` of a ref with none that day. Refs as the archive stores them. */
export interface ArchiveQuotes {
  today: readonly QuoteRow[];
  terms: readonly { ref: string; maturity: string | null; paymentSchedule: InzhurPayment[] }[];
  earlier: readonly ArchiveRow[];
}

/** A quote of the day in the provider feed's shape, so the press reads it as it read the feed. */
export interface ArchivedQuote extends InzhurQuote {
  observedAt: string;
}

/** `GET /view/quotes`: the day's quote of each linked ref, else its latest earlier `sell`. */
export interface QuotesBody {
  date: string;
  entries: ArchivedQuote[];
  earlier: { kind: InzhurQuote['kind']; ref: string; sellUAH: number; asOf: string }[];
}

/** Nothing when no asset is linked or no row is dated on or before today: a span then reads
 *  nothing, and the archive's read refuses one that ends before it starts. */
export function archiveSpan(
  assets: Asset[],
  transactions: Transaction[],
  today: string,
): ArchiveSpan | undefined {
  const refs = linkedRefs(assets);
  let first: string | undefined;
  for (const t of transactions)
    if (t.date <= today && (first === undefined || t.date < first)) first = t.date;
  if (refs.length === 0 || first === undefined) return undefined;
  return { refs: refs.sort(), from: addDays(first, -ARCHIVE_LOOKBACK_DAYS), to: today };
}

/** Each linked ref once, folded and sorted. */
export function linkedRefs(assets: Asset[]): string[] {
  return [...new Set(assets.flatMap((a) => (a.inzhur ? [normalizeRef(a.inzhur.ref)] : [])))].sort();
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const sortedAssets = (assets: Asset[]) =>
  [...assets].sort((a, b) => compare(a.createdAt, b.createdAt) || compare(a.id, b.id));

/** Both sources as `rebuildSnapshots` reads them: the user's rows, and the archive's resolved to
 *  every asset linked to each ref. SORTED, as the SPA's repository reads: rows arrive in no order,
 *  and the composers break ties and sum floats in input order. */
export function servedPrices(input: ServedRows): PriceRows {
  const assets = sortedAssets(input.assets);
  const order = new Map(assets.map((a, i) => [a.id, i]));
  const byAssetThenDay = (a: PriceRow, b: PriceRow) =>
    (order.get(a.assetId) ?? assets.length) - (order.get(b.assetId) ?? assets.length) ||
    compare(a.assetId, b.assetId) ||
    compare(a.asOf, b.asOf);
  // Every asset linked to a ref takes its rows; the sell basis is the only one read.
  const linked = new Map<string, string[]>();
  for (const a of assets) {
    if (a.inzhur === undefined) continue;
    const ref = normalizeRef(a.inzhur.ref);
    linked.set(ref, [...(linked.get(ref) ?? []), a.id]);
  }
  // ONE ROW PER ASSET AND DAY, as `PriceRows` asks, the lower price kept: a ref stored in two
  // spellings would otherwise let arrival order pick the price under one digest.
  const archive = input.archiveRows
    .flatMap(({ ref, asOf, price }) =>
      (linked.get(normalizeRef(ref)) ?? []).map((assetId) => ({ assetId, asOf, price })),
    )
    .sort((a, b) => byAssetThenDay(a, b) || a.price - b.price)
    .filter((r, i, rows) => i === 0 || byAssetThenDay(rows[i - 1], r) !== 0);
  return { user: [...input.userPrices].sort(byAssetThenDay), archive };
}

/** The composers' input over the rebuilt series, its rows sorted as `servedPrices` sorts. */
export function servedInput(input: ServedRows): ViewInput {
  const assets = sortedAssets(input.assets);
  const transactions = [...input.transactions].sort(
    (a, b) => compare(a.date, b.date) || compare(a.id, b.id),
  );
  const snapshots = rebuildSnapshots(assets, transactions, servedPrices(input), input.today);
  // A bond's terms, by the link's kind: a fund pays no coupon, whatever row names its ref.
  const served = new Map(input.paymentDates.map((r) => [normalizeRef(r.ref), r]));
  const paymentDates = new Map<string, readonly string[]>();
  const schedules = new Map<string, readonly InzhurPayment[]>();
  for (const a of assets) {
    const row = a.inzhur?.kind === 'bond' ? served.get(normalizeRef(a.inzhur.ref)) : undefined;
    if (row === undefined) continue;
    paymentDates.set(a.id, row.dates);
    schedules.set(a.id, row.schedule);
  }
  return { assets, transactions, snapshots, today: input.today, paymentDates, schedules };
}

/** The quotes are the user's rows alone, a carried day or an archive price being no record; the
 *  baseline reads both sources (`carriedValuesOn`), so a trade since its price is no change. */
export function dayQuotes(transactions: Transaction[], prices: PriceRows, date: string): DayQuotes {
  // Sorted, so that the key order of what is answered is not the order the rows arrived in.
  const sorted = [...prices.user].sort(
    (a, b) => compare(a.asOf, b.asOf) || compare(a.assetId, b.assetId),
  );
  const days = snapshotsOfPrices(transactions, sorted);
  // The stamp is when anything was saved, so it reads rows of every day.
  let savedAt: string | null = null;
  for (const { observedAt } of prices.user) {
    if (observedAt === undefined) continue;
    if (savedAt === null || observedAt > savedAt) savedAt = observedAt;
  }
  return {
    date,
    quotes: days.find((d) => d.date === date)?.quotes ?? {},
    previous: carriedValuesOn(transactions, prices, date),
    savedAt,
  };
}

/** Each asset's counts, as `asset.delete` removes them: every transaction naming it and every price
 *  row of it, a day its position held none included. */
export function deleteCounts(
  assets: readonly Asset[],
  transactions: readonly Transaction[],
  userPrices: readonly PriceRow[],
): Record<string, DeleteCount> {
  const counts = new Map(assets.map((a) => [a.id, { transactions: 0, quoteDays: 0 }]));
  for (const t of transactions) {
    const count = counts.get(t.assetId);
    if (count !== undefined) count.transactions += 1;
  }
  for (const p of userPrices) {
    const count = counts.get(p.assetId);
    if (count !== undefined) count.quoteDays += 1;
  }
  return Object.fromEntries(counts);
}

/** `buildView` over the rebuilt series, the rate beside it, and the rows the editors read. */
export function viewBody(input: ServedRows & { fx: Fx | undefined }): ViewBody {
  const served = servedInput(input);
  return {
    view: buildView(served),
    fx: input.fx ?? null,
    assets: served.assets,
    transactions: served.transactions,
    today: dayQuotes(served.transactions, servedPrices(input), input.today),
    deleteCounts: deleteCounts(served.assets, served.transactions, input.userPrices),
  };
}

/** The curve the Yield screen draws for `period`, cut at the caller's day as `buildView` cuts. */
export function seriesBody(rows: ServedRows, period: PeriodOption): SeriesBody {
  const { assets, snapshots, transactions } = ledgerAsOf(servedInput(rows));
  const w = windowView({ assets, snapshots, transactions, period });
  return { period, series: cumulativeYieldSeriesIn(snapshots, transactions, assets, w) };
}

/** One page of the Balances table, cut at the caller's day as `buildView` cuts. */
export function balancesBody(rows: ServedRows, page: number): BalancesBody {
  const { assets, snapshots, transactions } = ledgerAsOf(servedInput(rows));
  const cut = paginateSnapshots(snapshots, page);
  return {
    assets: assets.map((a) => a.id),
    rows: cut.rows.map((s) => buildBalanceRow(s, assets, transactions)),
    page: cut.page,
    total: cut.total,
    next: cut.next,
  };
}

/** `GET /view/day`: the facts `viewBody` carries for the caller's day, for any day. Cut at none, as
 *  a form reads every row. */
export function dayBody(rows: ServedRows, date: string): DayQuotes {
  return dayQuotes(rows.transactions, servedPrices(rows), date);
}

/** First by `order`, one per folded ref: a ref stored in two spellings must not let arrival order
 *  pick the row under one digest. */
function firstPerRef<T extends { ref: string }>(rows: readonly T[], order: (a: T, b: T) => number) {
  const kept = new Map<string, T>();
  for (const row of [...rows].sort(order)) {
    const ref = normalizeRef(row.ref);
    if (!kept.has(ref)) kept.set(ref, row);
  }
  return kept;
}

/** `GET /view/quotes`: each linked ref's quote of the caller's day in the feed's shape, under the
 *  link's kind, else its latest earlier `sell`. A fund has no terms, whatever row names its ref. */
export function quotesBody(rows: ServedRows): QuotesBody {
  const quotes = rows.quotes ?? { today: [], terms: [], earlier: [] };
  const links = new Map<string, { kind: InzhurQuote['kind']; ref: string }>();
  for (const a of rows.assets) {
    if (a.inzhur === undefined) continue;
    const ref = normalizeRef(a.inzhur.ref);
    links.set(`${a.inzhur.kind}:${ref}`, { kind: a.inzhur.kind, ref });
  }
  const bySpelling = (a: { ref: string }, b: { ref: string }) => compare(a.ref, b.ref);
  const basis = (name: string) =>
    firstPerRef(
      quotes.today.filter((r) => r.basis === name),
      (a, b) => bySpelling(a, b) || a.price - b.price,
    );
  const [sells, buys, navs] = [basis('sell'), basis('buy'), basis('nav')];
  const terms = firstPerRef(quotes.terms, bySpelling);
  const earlier = firstPerRef(
    quotes.earlier,
    (a, b) => compare(b.asOf, a.asOf) || bySpelling(a, b) || a.price - b.price,
  );

  const body: QuotesBody = { date: rows.today, entries: [], earlier: [] };
  for (const key of [...links.keys()].sort()) {
    const { kind, ref } = links.get(key)!;
    const sell = sells.get(ref);
    if (sell === undefined) {
      const last = earlier.get(ref);
      if (last !== undefined)
        body.earlier.push({ kind, ref: last.ref, sellUAH: last.price, asOf: last.asOf });
      continue;
    }
    const [buy, nav] = [buys.get(ref), navs.get(ref)];
    const bond = kind === 'bond' ? terms.get(ref) : undefined;
    const rates = {
      ...(sell.returnRateBuy === null ? {} : { buy: sell.returnRateBuy }),
      ...(sell.returnRateSell === null ? {} : { sell: sell.returnRateSell }),
    };
    body.entries.push({
      kind,
      ref: sell.ref,
      sellUAH: sell.price,
      ...(buy === undefined ? {} : { buyUAH: buy.price }),
      ...(nav === undefined ? {} : { navUAH: nav.price }),
      ...(bond?.maturity == null ? {} : { maturity: bond.maturity }),
      paymentSchedule: bond?.paymentSchedule ?? [],
      ...(Object.keys(rates).length === 0 ? {} : { returnRates: rates }),
      ...(sell.status === null ? {} : { status: sell.status }),
      observedAt: sell.observedAt,
    });
  }
  return body;
}
