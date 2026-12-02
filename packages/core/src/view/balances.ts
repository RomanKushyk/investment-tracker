// Pure data-shaping for the Balances screen. Covered by balances.test.ts.
import {
  assetStart,
  freeCashFromLedger,
  holdsNone,
  ledgerUnits,
  needsQuote,
  totalCapital,
} from '../derive';
import type { Asset, Snapshot, Transaction } from '../types';
import { BALANCES_PAGE_SIZE } from './balances-page';
import type { LedgerInput } from './input';

// A snapshot is "complete" if every asset that needs a quote that day has one.
export function isCompleteSnapshot(
  snapshot: Snapshot,
  assets: Asset[],
  transactions: Transaction[],
): boolean {
  const units = ledgerUnits(transactions, snapshot.date).units;
  return assets.every(
    (a) => !needsQuote(a, snapshot.date, units[a.id]) || snapshot.quotes[a.id] !== undefined,
  );
}

export function completeSnapshots(
  snapshots: Snapshot[],
  assets: Asset[],
  transactions: Transaction[],
): Snapshot[] {
  return snapshots
    .filter((s) => isCompleteSnapshot(s, assets, transactions))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export interface BalanceChartPoint {
  date: string;
  total: number;
}

export function balanceChartData(
  snapshots: Snapshot[],
  assets: Asset[],
  transactions: Transaction[],
): BalanceChartPoint[] {
  return completeSnapshots(snapshots, assets, transactions).map((s) => ({
    date: s.date,
    total: totalCapital(s, transactions),
  }));
}

export type BalanceCell =
  // `notHeld` flags a stored quote for a day the ledger holds no units of the asset: shown,
  // and left out of the row's total.
  | { status: 'value'; amount: number; notHeld?: true }
  | { status: 'pending' }
  // No quote, and none is needed on this date.
  | { status: 'none' };

export interface BalanceRow {
  date: string;
  cells: BalanceCell[]; // aligned with the `assets` array passed in
  cash: number;
  total: number | null; // null when any cell is 'pending' (design: "—")
}

export function buildBalanceRow(
  snapshot: Snapshot,
  assets: Asset[],
  transactions: Transaction[],
): BalanceRow {
  const units = ledgerUnits(transactions, snapshot.date).units;
  const cells = assets.map((a): BalanceCell => {
    // A stored quote is never hidden. `totalCapital` leaves out the one the ledger holds no
    // units behind, and the mark says so, so the row still adds up.
    const amount = snapshot.quotes[a.id];
    if (amount === undefined) {
      return needsQuote(a, snapshot.date, units[a.id]) ? { status: 'pending' } : { status: 'none' };
    }
    return holdsNone(units[a.id])
      ? { status: 'value', amount, notHeld: true }
      : { status: 'value', amount };
  });
  // The same predicate the chart filters on — named once so the two cannot drift.
  const complete = isCompleteSnapshot(snapshot, assets, transactions);
  return {
    date: snapshot.date,
    cells,
    // The free cash ON THIS ROW’S DAY, not the latest: the column moves with the
    // ledger now, where a carried-forward balance repeated one figure down the page.
    cash: freeCashFromLedger(transactions, snapshot.date),
    total: complete ? totalCapital(snapshot, transactions) : null,
  };
}

/** Whether a page carries a marked cell — the only question the footnote asks. */
export function pageHasNotHeldQuote(rows: BalanceRow[]): boolean {
  return rows.some((r) => r.cells.some((c) => c.status === 'value' && c.notHeld));
}

export interface SnapshotPage {
  rows: Snapshot[];
  page: number;
  total: number;
  /** The page after this one; null on the last page and past it, so the end is never inferred
   *  from a short page (AIP-158). */
  next: number | null;
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** What a row shows besides its date, in key order: rows alike in it are alike on the page. */
const shown = (s: Snapshot) =>
  JSON.stringify(Object.entries(s.quotes).sort(([a], [b]) => compare(a, b)));

/** Newest first in a TOTAL order, the date then the quotes, so a page never depends on arrival
 *  order; a page past the last is empty, never the last under another number (AIP-158). */
export function paginateSnapshots(snapshots: Snapshot[], page: number): SnapshotPage {
  const sorted = [...snapshots].sort(
    (a, b) => compare(b.date, a.date) || compare(shown(a), shown(b)),
  );
  const start = page * BALANCES_PAGE_SIZE;
  const end = start + BALANCES_PAGE_SIZE;
  // A negative offset would slice from the end.
  const valid = Number.isSafeInteger(page) && page >= 0;
  return {
    rows: valid ? sorted.slice(start, end) : [],
    page,
    total: sorted.length,
    next: valid && end < sorted.length ? page + 1 : null,
  };
}

/** One snapshot day, each asset's value keyed by its id. */
export interface AssetValuePoint {
  date: string;
  [assetId: string]: string | number;
}

/** Every snapshot day, so a missing key is a gap a line breaks at: unpriced, never 0, unless the
 *  ledger holds none. *Derived figures and the seed* */
export function assetValueSeries(
  snapshots: Snapshot[],
  assets: Asset[],
  transactions: Transaction[],
): AssetValuePoint[] {
  const starts = assets.map((a) => assetStart(a, transactions));
  return [...snapshots]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((s) => {
      const point: AssetValuePoint = { date: s.date };
      const units = ledgerUnits(transactions, s.date).units;
      assets.forEach((asset, i) => {
        const start = starts[i];
        if (start === undefined || s.date < start) return;
        const value = holdsNone(units[asset.id]) ? 0 : s.quotes[asset.id];
        if (value !== undefined) point[asset.id] = value;
      });
      return point;
    });
}

export interface BalancesView {
  chart: BalanceChartPoint[];
  byAsset: AssetValuePoint[];
  /** The first snapshot's date, which the pager states; the table itself is read page
   *  by page. */
  earliest: string | undefined;
}

export function balancesView({ assets, snapshots, transactions }: LedgerInput): BalancesView {
  return {
    chart: balanceChartData(snapshots, assets, transactions),
    byAsset: assetValueSeries(snapshots, assets, transactions),
    earliest: [...snapshots].sort((a, b) => a.date.localeCompare(b.date))[0]?.date,
  };
}
