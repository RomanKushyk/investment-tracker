// The shape of the «Атрибути» item's chart (`attributes-chart.md` § Signed): where its line begins,
// where its axis ends, and the dashed path drawn toward what was expected. No React and no
// recharts, so the figures it holds are the ones the tests read.
import { daysBetween } from '@quirenote/core/dates';
import type { Asset, Transaction } from '@quirenote/core/types';
import { expectedReferencePct, lastHeldDate, type BondCard } from '@quirenote/core/view/attributes';
import type { YieldSeriesPoint } from '@quirenote/core/view/yield';
import { itemYieldAxis, type YieldAxis } from './yield-axis';
import { lastDefinedIndex, withLine } from './yield-lines';

/** A point on the item's own time axis: `x` is its day, counted from the line's first. */
export interface ItemRow extends YieldSeriesPoint {
  x: number;
}

/** A dashed path from (x0, y0) to (x1, y1), in days and percent. */
export interface Segment {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** A bond's run-on, with the reference value it ends on printed beside its end point. */
export interface Extension extends Segment {
  label: number;
}

export type ItemChart =
  | { kind: 'none' }
  | {
      kind: 'line';
      /** The line's first day: the first a price values the position, which can fall after the
       *  first purchase the period row names. */
      first: string;
      /** The curve from that day to the asset's last point, every asset on the same days. */
      rows: ItemRow[];
      lastIdx: number;
      lastX: number;
      /** The axis ends here: the last point, or for a running bond its maturity. */
      end: number;
      xTicks: number[];
      axis: YieldAxis;
      /** The context lines, every other asset with a line in the window. */
      others: Asset[];
      final: number;
      /** A fund's expected path, from 0 on the first day. */
      reference?: Segment;
      /** A running bond's run-on from the last point to the reference at maturity. */
      extension?: Extension;
      /** The maturity day, where the axis is closed. */
      close?: number;
    };

export type ItemLine = Extract<ItemChart, { kind: 'line' }>;

/** recharts reads the last point for a pointer past the last tick, so the gate is ours: a pointer
 *  half a pixel past the line's end reads nothing. */
export const pastLastPoint = (pointerX: number, lastPx: number) => pointerX > lastPx + 0.5;

export interface ItemChartInput {
  series: YieldSeriesPoint[];
  asset: Asset;
  assets: Asset[];
  transactions: Transaction[];
  /** The bond card's, for a bond alone. */
  toMaturity: BondCard['toMaturity'] | undefined;
}

export function itemChart({
  series,
  asset,
  assets,
  transactions,
  toMaturity,
}: ItemChartInput): ItemChart {
  if (lastDefinedIndex(series, asset.id) < 0) return { kind: 'none' };
  const firstIdx = series.findIndex((p) => typeof p[asset.id] === 'number');
  const lastIdx = lastDefinedIndex(series, asset.id) - firstIdx;
  const first = series[firstIdx].date;
  const rows = series
    .slice(firstIdx, firstIdx + lastIdx + 1)
    .map((p): ItemRow => ({ ...p, x: daysBetween(first, p.date) }));
  const last = rows[lastIdx];
  const lastX = last.x;
  const final = last[asset.id] as number;

  // The position's last day on the ledger: nothing runs on toward one held at 0.
  const held = lastHeldDate(
    transactions,
    asset.id,
    rows.map((r) => r.date),
  );
  const stop = held !== undefined && held < last.date ? held : last.date;
  const soldOut = stop !== last.date;

  let reference: Segment | undefined;
  let extension: Extension | undefined;
  let close: number | undefined;
  if (asset.yieldType !== 'fixed_coupon') {
    reference = {
      x0: 0,
      y0: 0,
      x1: daysBetween(first, stop),
      y1: expectedReferencePct(asset.expectedPct, first, stop),
    };
  } else if (
    asset.maturity !== undefined &&
    toMaturity?.kind === 'running' &&
    toMaturity.daysTotal > 0 &&
    !soldOut &&
    asset.maturity > last.date
  ) {
    const y1 = expectedReferencePct(asset.expectedPct, first, asset.maturity);
    const x1 = daysBetween(first, asset.maturity);
    extension = { x0: lastX, y0: final, x1, y1, label: y1 };
    close = x1;
  }

  const end = extension ? extension.x1 : lastX;
  const others = withLine(rows, assets).filter((a) => a.id !== asset.id);
  const values = [0, reference?.y1, extension?.y1].filter((v): v is number => v !== undefined);
  for (const r of rows)
    for (const a of [asset, ...others]) {
      const v = r[a.id];
      if (typeof v === 'number') values.push(v);
    }
  return {
    kind: 'line',
    first,
    rows,
    lastIdx,
    lastX,
    end,
    xTicks: [...new Set([0, Math.round(end / 2), end])],
    axis: itemYieldAxis(Math.min(...values), Math.max(...values)),
    others,
    final,
    reference,
    extension,
    close,
  };
}
