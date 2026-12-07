// Pure glue for the Attributes screen's facts: imports core/ only and returns
// structured tokens, so the label words and the ordinal assembly live in the
// component layer.
import { couponPerPayment, nextUnsettledCouponDate } from '../accrual';
import { daysBetween } from '../dates';
import { holdsNone, ledgerUnits, purchaseUnitPrice, unitsByAsset } from '../derive';
import { impliedYield } from '../inzhur/dcf';
import { matchAssets, NO_UNITS, type ParsedFeed } from '../inzhur/parse';
import type { Asset, PayoutSchedule, Transaction } from '../types';
import type { ClockInput, FeedInput, LedgerInput, PaymentDatesInput } from './input';
import { yieldView } from './yield';

export function dividendDayOfMonth(
  transactions: Transaction[],
  assetId: string,
): number | undefined {
  const matches = transactions.filter(
    (t) => t.type === 'dividend_accrual' && t.assetId === assetId,
  );
  if (matches.length === 0) return undefined;
  const latest = matches.reduce((a, b) => (a.date > b.date ? a : b));
  return Number(latest.date.slice(-2));
}

export interface PayoutScheduleFact {
  schedule: PayoutSchedule;
  day?: number; // latest dividend day-of-month; undefined for 'none' or no history
}

// The "Payout schedule" fact for non-bond assets; Attributes.tsx assembles the
// label from SCHEDULE_LABEL and the ordinal.
export function payoutScheduleFact(asset: Asset, transactions: Transaction[]): PayoutScheduleFact {
  if (asset.payoutSchedule === 'none') return { schedule: 'none' };
  return { schedule: asset.payoutSchedule, day: dividendDayOfMonth(transactions, asset.id) };
}

/**
 * YTM AT PURCHASE, DERIVED: the yield the price this holder actually paid
 * implies, against the bond's own published schedule, on the day they bought.
 *
 * It is the one bond attribute that genuinely CANNOT be folded into the coupon
 * rate — the coupon is set at issuance and is one number for life, while YTM
 * depends on the price paid, so the same bond bought on two dates has two of
 * them (`docs/reference/OVDP-COUPON-STRUCTURE.md`). But it is not a number a
 * person should have to compute: every input is already stored.
 *
 * THREE PIECES, and each can be absent — the PRICE (`unitPrice` on the first
 * purchase, which only newer rows carry), the SCHEDULE (the provider's, so the
 * asset must be linked and in the feed) and the DATE. `undefined` whenever any
 * is missing, and the caller then shows the stored `expectedPct`: not a fallback
 * to a worse number so much as to the only number available.
 *
 * NOT STORED, the same rule the DCF module states for a derived price: the
 * premises are captured, the conclusion never is. A stored YTM would go stale
 * the moment the schedule was revised, with nothing to say so.
 */
export function derivedYtmPct(
  asset: Asset,
  transactions: Transaction[],
  feed: ParsedFeed | undefined,
): number | undefined {
  if (asset.yieldType !== 'fixed_coupon' || feed === undefined) return undefined;
  const bought = purchaseUnitPrice(transactions, asset.id);
  if (bought === undefined) return undefined;
  // `NO_UNITS`, not a bare `{}` — the shared constant, for the reason its own doc
  // gives. The per-asset `matchAssets` rebuild is deliberate and matches the three
  // call sites in `daily-quotes/suggestions.ts`; `Attributes` memoizes the loop.
  const [match] = matchAssets([asset], feed, NO_UNITS).linked;
  if (match === undefined) return undefined;
  // `bought.date`, NOT `asset.firstPurchase` — the price is discounted against
  // the day it was actually paid. The two are independently editable and need
  // not agree; see `purchaseUnitPrice`.
  const solved = impliedYield(bought.price, match.quote.paymentSchedule, bought.date, 'ytm');
  // `unbracketed` and `not_applicable` are FINDINGS, not failures — a price no
  // yield can produce, or a schedule already spent — but neither is a figure to
  // print, so both read the same way here.
  return solved.kind === 'solved' ? solved.yieldPct : undefined;
}

/**
 * The item's reference, in percent: the stored expected return a year, taken linearly over the
 * item's own span, 0 on `lineStart` (*Metric families and windows*). /yield's «проти очікуваної»
 * column divides every row by the window's one span, so for an asset bought after the window opens
 * the two differ. A total-return rate beside a capital-gain line: what an asset pays out is the gap.
 */
export function expectedReferencePct(expectedPct: number, lineStart: string, on: string): number {
  return (expectedPct * daysBetween(lineStart, on)) / 365;
}

/** The last of `dates` (ascending) on which the ledger still held the asset, or none; a position
 *  the ledger cannot count counts as held. The reference stops there, not on a sale's proceeds. */
export function lastHeldDate(
  transactions: Transaction[],
  assetId: string,
  dates: string[],
): string | undefined {
  for (let i = dates.length - 1; i >= 0; i--) {
    if (!holdsNone(ledgerUnits(transactions, dates[i]).units[assetId])) return dates[i];
  }
  return undefined;
}

export interface BondCard {
  kind: 'bond';
  asset: Asset;
  /** Solved from the paid price against the feed's schedule; absent without either. */
  ytm: number | undefined;
  /** What one payment pays THIS position, from the rate and the ledger's units. */
  coupon: number | undefined;
  /** The ledger's walk, never the stored pointer, which a recorded payout leaves behind. */
  nextCoupon: string | undefined;
  /** At the view's day; absent with no stored maturity. A matured bond pays no more coupons.
   *  `daysTotal` runs from the first purchase to maturity, the span «Атрибути»'s bar covers; the
   *  two are stored apart, so it can be zero or negative, and then there is no span to draw. */
  toMaturity:
    | { kind: 'running'; daysLeft: number; daysTotal: number }
    | { kind: 'matured'; daysTotal: number }
    | undefined;
}

export interface MarketCard {
  kind: 'market';
  asset: Asset;
  /** `/yield`'s annualized figure at the full history, read off its row. */
  actualAnnualized: number | undefined;
  /** The mark `/yield` puts on the same figure, so the two screens agree on it. */
  shortBasis: boolean;
  payoutSchedule: PayoutScheduleFact;
}

export type AttributeCard = BondCard | MarketCard;

/** The Attributes screen's facts, one card per asset. A market asset's return is `/yield`'s
 *  row at `all`, the full history. */
export function attributesView(input: LedgerInput & ClockInput & FeedInput & PaymentDatesInput): {
  cards: AttributeCard[];
} {
  const { transactions, feed, paymentDates, today } = input;
  const units = unitsByAsset(transactions);
  return {
    cards: yieldView({ ...input, period: 'all' }).rows.map((row): AttributeCard => {
      const { asset } = row;
      if (asset.yieldType === 'fixed_coupon') {
        const { maturity } = asset;
        // Redeemed on its maturity day, so that day already counts as matured.
        const toMaturity = ((): BondCard['toMaturity'] => {
          if (maturity === undefined) return undefined;
          const daysTotal = daysBetween(asset.firstPurchase, maturity);
          return today < maturity
            ? { kind: 'running', daysLeft: daysBetween(today, maturity), daysTotal }
            : { kind: 'matured', daysTotal };
        })();
        const matured = toMaturity?.kind === 'matured';
        return {
          kind: 'bond',
          asset,
          ytm: derivedYtmPct(asset, transactions, feed),
          coupon: matured ? undefined : couponPerPayment(asset, units[asset.id]),
          nextCoupon: matured
            ? undefined
            : nextUnsettledCouponDate(asset, transactions, {
                schedule: paymentDates?.get(asset.id),
              }),
          toMaturity,
        };
      }
      return {
        kind: 'market',
        asset,
        actualAnnualized: row.annualized,
        shortBasis: row.shortBasis,
        payoutSchedule: payoutScheduleFact(asset, transactions),
      };
    }),
  };
}
