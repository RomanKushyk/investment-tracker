import { describe, expect, it } from 'vitest';

import { buildSeedSnapshots, SEED_ASSETS, SEED_TRANSACTIONS } from '../seed';
import { netDeposits } from '../derive';
import { PERIOD_OPTIONS } from '../period';
import type { Asset, Transaction } from '../types';
import {
  mostUnderweightAsset,
  nextPayoutRows,
  overviewView,
  totalReturnKpi,
  totalReturnKpiIn,
  portfolioXirrIn,
  netResultIn,
} from './overview';
import { OFF_LIST_INPUT, PUBLISHED_INPUT, TEST_LEDGERS } from './test-ledgers';
import { yieldView } from './yield';

const TOTAL = 149016.36;
const VALUES = { reit: 68702.1, energy: 60086.09, ovdp8976: 15846.3, ovdp6475: 4374.12 };

describe('mostUnderweightAsset', () => {
  it('picks OVDP …8976 (-6.4pp, the most negative allocation delta) on seed data', () => {
    const r = mostUnderweightAsset(SEED_ASSETS, VALUES, TOTAL);
    expect(r?.asset.id).toBe('ovdp8976');
    expect(r?.deltaPp).toBeCloseTo(-6.365, 2);
    expect(r?.topUp).toBeCloseTo(11429.49, 0); // D5#4
  });

  it('returns undefined when there are no assets', () => {
    expect(mostUnderweightAsset([], {}, 0)).toBeUndefined();
  });

  it('returns undefined when total is 0 (empty DB), even with assets present — avoids a nonsense "top up ₴0.00" hint', () => {
    expect(mostUnderweightAsset(SEED_ASSETS, {}, 0)).toBeUndefined();
  });

  it('returns undefined on a negative or non-finite total — no top-up off a short ledger', () => {
    expect(mostUnderweightAsset(SEED_ASSETS, VALUES, -10000)).toBeUndefined();
    expect(mostUnderweightAsset(SEED_ASSETS, VALUES, NaN)).toBeUndefined();
  });

  it('returns undefined when no asset is under its target — never a negative top-up', () => {
    // Targets summing to 92: Energy, the least over, would read "top up −799,24 ₴".
    const targets: Record<string, number> = { reit: 40, energy: 40, ovdp8976: 10, ovdp6475: 2 };
    const assets = SEED_ASSETS.map((a) => ({ ...a, targetPct: targets[a.id] }));
    expect(mostUnderweightAsset(assets, VALUES, TOTAL)).toBeUndefined();
  });
});

describe('totalReturnKpi (audit §5 family, additive to the pinned Capital gain)', () => {
  const snaps = buildSeedSnapshots();

  it('demo: +₴9,398.27 over net deposits 139 618,09 → +6.7314%', () => {
    // +₴5 839,99 / +4,08 % was this card while the ₴3 558,28 of withdrawn dividends
    // was invisible: the gain was short by exactly the money that left the perimeter.
    const kpi = totalReturnKpi(snaps, SEED_TRANSACTIONS);
    expect(kpi.uah).toBeCloseTo(9398.27, 2);
    expect(kpi.roi! * 100).toBeCloseTo(6.7314, 4);
  });

  it('roi is null when external capital is not positive (the basis guard) → UI sub renders "—"', () => {
    // Dropping the deposits drops the cash they created too, because free cash is
    // DERIVED: the basis goes negative rather than to zero, and the same guard holds.
    const noDeposits = SEED_TRANSACTIONS.filter((t) => t.type !== 'deposit');
    expect(netDeposits(noDeposits)).toBeCloseTo(-3558.28, 2);
    expect(totalReturnKpi(snaps, noDeposits).roi).toBeNull();
  });

  it('empty stores → 0 value, null roi (zero-value live empty state)', () => {
    const kpi = totalReturnKpi([], []);
    expect(kpi.uah).toBe(0);
    expect(kpi.roi).toBeNull();
  });
});

describe('nextPayoutRows', () => {
  // The reference date is the seed's last snapshot, so every assertion below is
  // what the screen showed before the roll existed: unchanged, not re-pinned.
  const ON = '2026-07-27';
  const rows = nextPayoutRows(SEED_ASSETS, SEED_TRANSACTIONS, ON);

  it('excludes assets with payoutSchedule "none" (Energy)', () => {
    expect(rows.some((r) => r.assetId === 'energy')).toBe(false);
  });

  it('bond rows use couponAmount + nextCoupon (UI renders "₴1,240 · 25 Aug")', () => {
    const bond = rows.find((r) => r.assetId === 'ovdp8976');
    expect(bond).toMatchObject({
      kind: 'coupon',
      assetRef: '…8976',
      amount: 1240,
      approx: false,
      date: '2026-08-25',
    });
  });

  it('dividend-bearing assets estimate the latest dividend amount (approx), next date = latest + 1 month', () => {
    const reit = rows.find((r) => r.assetId === 'reit');
    expect(reit).toMatchObject({
      kind: 'dividend',
      assetRef: 'REIT',
      approx: true,
      date: '2026-08-10',
    });
    expect(reit?.amount).toBeCloseTo(700.36, 2);
  });

  it('is sorted soonest-first', () => {
    const dates = rows.map((r) => r.date);
    expect([...dates].sort()).toEqual(dates);
  });

  it('a new dividend asset with no accrual yet is skipped (nothing to estimate from)', () => {
    const newAsset: Asset = {
      id: 'new1',
      name: 'New Fund',
      code: 'NF',
      colorKey: 'c1',
      yieldType: 'dividends',
      expectedPct: 10,
      targetPct: 5,
      payoutSchedule: 'monthly',
      firstPurchase: '2026-07-27',
      createdAt: '2026-07-27T10:00:00',
    };
    const withNew = nextPayoutRows([...SEED_ASSETS, newAsset], SEED_TRANSACTIONS, ON);
    expect(withNew.some((r) => r.assetId === 'new1')).toBe(false);
  });

  it('a bond with neither a coupon date nor a maturity date is skipped (no date is invented)', () => {
    const txs: Transaction[] = [];
    expect(nextPayoutRows([userBond()], txs, ON)).toEqual([]);
  });
});

// A user-created fixed-coupon asset: these used to be skipped in silence. The
// seed's own bonds carry both attributes, which is why the gap was invisible.
function userBond(over: Partial<Asset> = {}): Asset {
  return {
    id: 'bond2',
    name: 'OVDP UA0000000000',
    code: 'GB',
    colorKey: 'c2',
    yieldType: 'fixed_coupon',
    expectedPct: 15,
    targetPct: 5,
    payoutSchedule: 'semiannual',
    firstPurchase: '2026-07-27',
    createdAt: '2026-07-27T10:00:00',
    ...over,
  };
}

describe('nextPayoutRows — user-created fixed-coupon assets (P3 fix)', () => {
  const buy: Transaction = {
    id: 'b9',
    date: '2026-07-27',
    type: 'buy',
    assetId: 'bond2',
    amount: 10000,
  };

  it('projects an estimated coupon when the asset states no couponAmount', () => {
    const rows = nextPayoutRows([userBond({ nextCoupon: '2026-09-15' })], [buy], '2026-07-27');
    expect(rows).toEqual([
      {
        assetId: 'bond2',
        kind: 'coupon',
        assetRef: '…0000',
        amount: 750,
        approx: true,
        date: '2026-09-15',
      },
    ]);
  });

  it('dates a stated coupon at maturity when no next coupon is recorded', () => {
    const rows = nextPayoutRows(
      [userBond({ couponAmount: 500, maturity: '2027-03-01' })],
      [buy],
      '2026-07-27',
    );
    expect(rows).toEqual([
      {
        assetId: 'bond2',
        kind: 'coupon',
        assetRef: '…0000',
        amount: 500,
        approx: false,
        date: '2027-03-01',
      },
    ]);
  });

  it('leaves every seed row byte-identical (additive-only, D5)', () => {
    const withUser = nextPayoutRows(
      [...SEED_ASSETS, userBond({ nextCoupon: '2026-09-15' })],
      [...SEED_TRANSACTIONS, buy],
      '2026-07-27',
    );
    expect(withUser.filter((r) => r.assetId !== 'bond2')).toEqual(
      nextPayoutRows(SEED_ASSETS, SEED_TRANSACTIONS, '2026-07-27'),
    );
  });
});

// The card is called "Next payouts" and it was offering dates in the past,
// because the seed's last accrual predates the day the app printed.
describe('nextPayoutRows — nothing offered is in the past', () => {
  const buy = (assetId: string): Transaction => ({
    id: `b-${assetId}`,
    date: '2026-02-03',
    type: 'buy',
    assetId,
    amount: 10000,
  });

  it('rolls a DIVIDEND forward by whole periods until it is on or after the date', () => {
    const rows = nextPayoutRows(SEED_ASSETS, SEED_TRANSACTIONS, '2026-08-19');
    expect(rows.find((r) => r.assetId === 'reit')?.date).toBe('2026-09-10');
    // Two periods behind rolls twice, not once.
    const far = nextPayoutRows(SEED_ASSETS, SEED_TRANSACTIONS, '2026-10-01');
    expect(far.find((r) => r.assetId === 'reit')?.date).toBe('2026-10-10');
  });

  it('offers the projected date itself when it is exactly the reference date', () => {
    // The boundary: "on or after", so a payout due today is still next.
    const rows = nextPayoutRows(SEED_ASSETS, SEED_TRANSACTIONS, '2026-08-10');
    expect(rows.find((r) => r.assetId === 'reit')?.date).toBe('2026-08-10');
  });

  it('rolls a COUPON too — the pointer is as stale as the accrual was', () => {
    // `nextCoupon` only ever moves through the confirm, so an unrecorded coupon leaves
    // it frozen in the past exactly as the dividend was; the card walks on from it.
    const bond = SEED_ASSETS.find((a) => a.id === 'ovdp8976')!;
    const rows = nextPayoutRows([bond], [buy('ovdp8976')], '2026-09-01');
    expect(rows[0].date).toBe('2027-02-25'); // 25.08 was missed; the next is half a year on
  });

  it('never rolls a coupon past maturity', () => {
    const bond = SEED_ASSETS.find((a) => a.id === 'ovdp8976')!; // matures 2027-02-25
    const rows = nextPayoutRows([bond], [buy('ovdp8976')], '2028-01-01');
    // The final coupon lands ON maturity and the roll stops there, so a matured bond
    // drops off the card rather than projecting forever.
    expect(rows).toEqual([]);
  });

  it('every row is on or after the reference date, on the seed and past it', () => {
    for (const on of ['2026-07-27', '2026-08-19', '2026-12-31', '2027-01-15']) {
      for (const row of nextPayoutRows(SEED_ASSETS, SEED_TRANSACTIONS, on)) {
        expect(row.date >= on).toBe(true);
      }
    }
  });
});

// The walk's occurrence, not the stored pointer: a coupon recorded ahead, or one the ledger held
// none of at the end of the day before it, is not next. *Metric families and windows*
describe('nextPayoutRows — a coupon the walk passes is not next', () => {
  const sale = (date: string): Transaction => ({
    id: 's2',
    date,
    type: 'sell',
    assetId: 'ovdp8976',
    amount: 15800,
    quantity: 15,
  });
  const buyBack = (date: string): Transaction => ({
    id: 'b9',
    date,
    type: 'buy',
    assetId: 'ovdp8976',
    amount: 5300,
    quantity: 5,
  });
  const payout = (date: string): Transaction => ({
    id: 'p9',
    date,
    type: 'interest_payout',
    assetId: 'ovdp8976',
    amount: 1240,
  });
  const bondRow = (rows: Transaction[], on: string) =>
    nextPayoutRows(SEED_ASSETS, [...SEED_TRANSACTIONS, ...rows], on).find(
      (r) => r.assetId === 'ovdp8976',
    );

  it('passes a coupon the ledger held none of on its record date', () => {
    // Sold out on 01.07 and 5 bought back on the payment day: none were held at the end of 24.08.
    expect(bondRow([sale('2026-07-01'), buyBack('2026-08-25')], '2026-08-20')?.date).toBe(
      '2027-02-25',
    );
  });

  it('passes a coupon recorded ahead of its date', () => {
    expect(bondRow([payout('2026-08-20')], '2026-08-20')?.date).toBe('2027-02-25');
  });

  it('passes the occurrence after a missed one when it is recorded ahead, or not owed', () => {
    // 25.08.2026 was never recorded. Stepping off it lands on 25.02.2027, which is settled by a
    // payout five days early in one ledger and held none of on 24.02.2027 in the other.
    expect(bondRow([payout('2027-02-20')], '2027-02-20')).toBeUndefined();
    expect(bondRow([sale('2026-09-01'), buyBack('2027-02-25')], '2027-02-20')).toBeUndefined();
  });

  it('dates a maturity-only payment on or after the day, never before it', () => {
    const maturityOnly = userBond({ couponAmount: 500, maturity: '2027-03-01' });
    const buy: Transaction = {
      id: 'b9',
      date: '2026-07-27',
      type: 'buy',
      assetId: 'bond2',
      amount: 10000,
    };
    expect(nextPayoutRows([maturityOnly], [buy], '2027-03-01')[0]?.date).toBe('2027-03-01');
    expect(nextPayoutRows([maturityOnly], [buy], '2027-03-02')).toEqual([]);
  });

  it('passes a maturity-only payment recorded ahead, as it passes a coupon', () => {
    const maturityOnly = userBond({ couponAmount: 500, maturity: '2027-03-01' });
    const rows: Transaction[] = [
      { id: 'b9', date: '2026-07-27', type: 'buy', assetId: 'bond2', amount: 10000, quantity: 10 },
      { id: 'p9', date: '2027-02-26', type: 'interest_payout', assetId: 'bond2', amount: 500 },
    ];
    expect(nextPayoutRows([maturityOnly], rows, '2027-02-26')).toEqual([]);
  });
});

describe('next payouts step through the published dates the build carries', () => {
  const dates = (input: typeof PUBLISHED_INPUT) =>
    overviewView({ ...input, period: 'all' }).nextPayouts.map((r) => r.date);

  it('dates the coupon on the published date, not the 182-day step', () => {
    expect(dates(PUBLISHED_INPUT)).toEqual(['2026-09-30']);
    expect(dates({ ...PUBLISHED_INPUT, paymentDates: undefined })).toEqual(['2026-10-01']);
  });

  it('start on the published date a stored date a day past it stands for', () => {
    expect(dates(OFF_LIST_INPUT)).toEqual(['2027-12-01']);
    expect(dates({ ...OFF_LIST_INPUT, paymentDates: undefined })).toEqual(['2027-12-02']);
  });
});

describe('the windowed KPI (A40) — and the XIRR beside it (D-8)', () => {
  const snaps = buildSeedSnapshots();
  const full = { from: '2026-02-03', to: '2026-07-27', clamped: false };

  it('reduces exactly at the full history — the property the design hangs on', () => {
    expect(totalReturnKpiIn(snaps, SEED_TRANSACTIONS, full)).toEqual(
      totalReturnKpi(snaps, SEED_TRANSACTIONS),
    );
    expect(portfolioXirrIn(snaps, SEED_TRANSACTIONS, full)).toBeCloseTo(
      portfolioXirrIn(snaps, SEED_TRANSACTIONS, undefined)!,
      10,
    );
  });

  it('reproduces the seed’s +14,87 % unwindowed, and moves under a window', () => {
    // THE WINDOW NOW READS LOWER, and the direction is not a law either way: the full
    // history collects five months of payouts returned to the investor early, where the
    // last three months hold only ₴586 of them. Before the payouts entered the ledger
    // the full history read +8,93 % and any window beat it; a window is a different
    // span over a different flow set, and the only invariant is that it MOVES.
    const unwindowed = portfolioXirrIn(snaps, SEED_TRANSACTIONS, full)! * 100;
    expect(unwindowed).toBeCloseTo(14.87, 1);
    const m3 = { from: '2026-04-27', to: '2026-07-27', clamped: false };
    expect(portfolioXirrIn(snaps, SEED_TRANSACTIONS, m3)! * 100).toBeCloseTo(13.93, 1);
  });

  it('a deposit entered since the last snapshot still counts (the A39 regression, not repeated)', () => {
    const later: Transaction = {
      id: 'late-dep',
      date: '2026-08-05',
      type: 'deposit',
      assetId: '',
      amount: 10_000,
    };
    const withDep = totalReturnKpiIn(snaps, [...SEED_TRANSACTIONS, later], full);
    const without = totalReturnKpiIn(snaps, SEED_TRANSACTIONS, full);
    // Capital did not move, so fresh deposits must reduce the net return by exactly
    // that much.
    expect(without.uah! - withDep.uah!).toBeCloseTo(10_000, 6);
  });
});

describe('the windowed KPIs move — the half a reduction test cannot see', () => {
  const snaps = buildSeedSnapshots();
  const full = { from: '2026-02-03', to: '2026-07-27', clamped: false };
  const m3 = { from: '2026-04-27', to: '2026-07-27', clamped: false };

  it('netResultIn reduces, and then actually changes under a window', () => {
    expect(netResultIn(snaps, SEED_TRANSACTIONS, full).uah).toBeCloseTo(4452.61, 2);
    expect(netResultIn(snaps, SEED_TRANSACTIONS, full).pct! * 100).toBeCloseTo(3.08, 2);
    // The point of the test: a card on the full history with a sub-line pointing at the window's left end.
    expect(netResultIn(snaps, SEED_TRANSACTIONS, m3).uah).not.toBeCloseTo(4452.61, 2);
  });

  it('the windowed ROI is a RATIO, not globalRoi fed the wrong shape', () => {
    // `globalRoi(total, deposits)` is `(total − deposits) / deposits`. Handing
    // it the windowed gain and the windowed basis subtracted the basis twice
    // and rendered −94,43 % on a portfolio that was up. Only a window shows it:
    // at the full history `open` is 0 and the two expressions agree.
    const k = totalReturnKpiIn(snaps, SEED_TRANSACTIONS, m3);
    expect(k.uah).toBeGreaterThan(0);
    expect(k.roi).toBeGreaterThan(0);
    expect(k.roi).toBeLessThan(0.2);
  });
});

describe('the windowed edge cases the seed cannot show (A40 review)', () => {
  const snaps = buildSeedSnapshots();
  const m3 = { from: '2026-04-27', to: '2026-07-27', clamped: false };

  it('a window opening before the first VALUATION has no baseline, and says so', () => {
    // Held since February, first valued in June. Measuring from 0 would report
    // the entire portfolio as three months' return, at several hundred percent.
    const lateSnaps = snaps.filter((s) => s.date >= '2026-06-01');
    expect(totalReturnKpiIn(lateSnaps, SEED_TRANSACTIONS, m3).roi).toBeNull();
    expect(portfolioXirrIn(lateSnaps, SEED_TRANSACTIONS, m3)).toBeNull();
    // …but the FULL history opens against nothing HELD, which is not the same
    // thing: 0 is the right opening value there, and the figures must survive.
    expect(totalReturnKpiIn(snaps, SEED_TRANSACTIONS, undefined).roi).not.toBeNull();
  });

  it('a window with no baseline has no figure, not a zero', () => {
    const lateSnaps = snaps.filter((s) => s.date >= '2026-06-01');
    expect(totalReturnKpiIn(lateSnaps, SEED_TRANSACTIONS, m3)).toEqual({ uah: null, roi: null });
    expect(netResultIn(lateSnaps, SEED_TRANSACTIONS, m3)).toEqual({ uah: null, pct: null });
  });

  it('the full history and a clamped window keep 0 as their opening value', () => {
    const lateSnaps = snaps.filter((s) => s.date >= '2026-06-01');
    // The seed's first transaction day: nothing is held on its eve, so 0 is the right opening.
    const clamped = { from: '2026-02-03', to: '2026-07-27', clamped: true };
    for (const w of [undefined, clamped]) {
      for (const uah of [
        totalReturnKpiIn(lateSnaps, SEED_TRANSACTIONS, w).uah,
        netResultIn(lateSnaps, SEED_TRANSACTIONS, w).uah,
      ]) {
        expect(uah).not.toBeNull();
        expect(Number.isFinite(uah)).toBe(true);
      }
    }
    expect(totalReturnKpiIn(lateSnaps, SEED_TRANSACTIONS, clamped)).toEqual(
      totalReturnKpiIn(lateSnaps, SEED_TRANSACTIONS, undefined),
    );
  });

  it('a basis withdrawn down to dust renders "—", not a division by it', () => {
    // The window opens at 140 940,62 and takes 3 942 of deposits, so a
    // withdrawal past 144 882 leaves under a hryvnia of capital to measure
    // against. `basis <= 0` alone would not catch it — the sign is fine and the
    // magnitude is the problem.
    const out: Transaction = {
      id: 'big-withdrawal',
      date: '2026-05-01',
      type: 'withdrawal',
      assetId: '',
      amount: 144_882,
    };
    expect(totalReturnKpiIn(snaps, [...SEED_TRANSACTIONS, out], m3).roi).toBeNull();

    // A withdrawal that leaves REAL capital behind is not the same case and
    // must still report: a large percentage on a small remaining basis is a
    // fact about the portfolio, not an artefact of the formula.
    const smaller: Transaction = { ...out, id: 'w2', amount: 50_000 };
    expect(totalReturnKpiIn(snaps, [...SEED_TRANSACTIONS, smaller], m3).roi).not.toBeNull();
  });

  it('a SELL does not count twice, though the sold asset keeps its last quote', () => {
    // The seed goes on quoting …8976 after all 15 units are sold, and `quotesAsOf` would
    // carry a last quote forward even if it stopped. Counting that AND the proceeds invents a gain.
    const sell: Transaction = {
      id: 'sell-8976',
      date: '2026-06-01',
      type: 'sell',
      assetId: 'ovdp8976',
      amount: 15_800,
      quantity: 15,
    };
    const withSell = netResultIn(snaps, [...SEED_TRANSACTIONS, sell], m3);
    const without = netResultIn(snaps, SEED_TRANSACTIONS, m3);
    // Selling near market is close to return-neutral; a double count would add
    // the whole ~15 800 to the gain.
    expect(Math.abs(withSell.uah! - without.uah!)).toBeLessThan(1_000);
  });

  it('a window that ends before the last snapshot reads no snapshot after its end', () => {
    const w = { from: '2026-03-01', to: '2026-05-31', clamped: false };
    const upTo = snaps.filter((s) => s.date <= w.to);
    expect(netResultIn(snaps, SEED_TRANSACTIONS, w)).toEqual(
      netResultIn(upTo, SEED_TRANSACTIONS, w),
    );
  });

  it('a position sold out before the window opens adds nothing to it', () => {
    // The seed goes on quoting …8976 after the sale, at the window's opening end too.
    const sell: Transaction = {
      id: 'sell-8976',
      date: '2026-04-01',
      type: 'sell',
      assetId: 'ovdp8976',
      amount: 15_800,
      quantity: 15,
    };
    const without8976 = snaps.map((s) => ({
      ...s,
      quotes: Object.fromEntries(Object.entries(s.quotes).filter(([id]) => id !== 'ovdp8976')),
    }));
    const others = SEED_TRANSACTIONS.filter((t) => t.assetId !== 'ovdp8976');
    expect(netResultIn(snaps, [...SEED_TRANSACTIONS, sell], m3).uah).toBeCloseTo(
      netResultIn(without8976, others, m3).uah!,
      6,
    );
  });

  it('a sale with no units keeps the quote: the ledger cannot tell it sold out', () => {
    const sell: Transaction = {
      id: 'sell-8976',
      date: '2026-06-01',
      type: 'sell',
      assetId: 'ovdp8976',
      amount: 15_800,
    };
    const withSell = netResultIn(snaps, [...SEED_TRANSACTIONS, sell], m3);
    const without = netResultIn(snaps, SEED_TRANSACTIONS, m3);
    expect(withSell.uah! - without.uah!).toBeCloseTo(15_800, 6);
  });
});

describe("overviewView — the assets card's yield column is /yield's Δ", () => {
  // The ledger sells part of energy's holding and holds an asset no snapshot quotes.
  const input = TEST_LEDGERS.find((l) => l.name === 'sold-and-unquoted')!.input;

  it.each(PERIOD_OPTIONS)(
    "%s: every row is /yield's figure, the sale proceeds included",
    (period) => {
      const at = { ...input, period };
      const view = overviewView(at);
      // Every period's window holds the sale, so each case counts its proceeds.
      expect(view.window!.from <= '2026-07-15').toBe(true);
      expect(view.rows.map((r) => [r.asset.id, r.yield])).toStrictEqual(
        yieldView(at).rows.map((r) => [r.asset.id, r.deltaTotal]),
      );
    },
  );

  it('an asset no snapshot quotes has no figure, never −100 %', () => {
    const rows = overviewView({ ...input, period: 'all' }).rows;
    expect(rows.find((r) => r.asset.id === 'fresh')!.yield).toBeUndefined();
  });
});
