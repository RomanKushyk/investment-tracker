// The «Атрибути» item's chart, drawn as `attributes-chart.md` § Signed has it: a time axis from the
// line's first priced day, three dates, a fund's dashed expected path, a running bond's run-on to
// the reference at its maturity, and nothing past a position that was sold.
import { describe, expect, it } from 'vitest';

import { addDays } from '@quirenote/core/dates';
import { makeFormat } from '@quirenote/core/money';
import type { Asset } from '@quirenote/core/types';
import { TEST_LEDGERS } from '@quirenote/core/view/test-ledgers';
import { seriesOf, viewOf, type AllTables } from '../../__fixtures__/stored-view';
import { itemChart } from './attribute-chart';

const f = makeFormat('uk');
const TODAY = '2026-07-28';
const ledger = (name: string): AllTables => TEST_LEDGERS.find((l) => l.name === name)!.input;
const SEED = ledger('seed');

const withAsset = (id: string, patch: Partial<Asset>): AllTables => ({
  ...SEED,
  assets: SEED.assets.map((x) => (x.id === id ? { ...x, ...patch } : x)),
});

/** The item's chart as the screen builds it: the served curve, the served card. */
function chartOf(tables: AllTables, id: string) {
  const { series } = seriesOf(tables, 'all', TODAY);
  const { view, assets, transactions } = viewOf(tables, TODAY);
  const card = view.attributes.cards.find((c) => c.asset.id === id)!;
  return itemChart({
    series,
    asset: card.asset,
    assets,
    transactions,
    toMaturity: card.kind === 'bond' ? card.toMaturity : undefined,
  });
}

function line(tables: AllTables, id: string) {
  const chart = chartOf(tables, id);
  if (chart.kind !== 'line') throw new Error(`no line for ${id}`);
  return chart;
}

const dates = (c: ReturnType<typeof line>) => c.xTicks.map((x) => f.dateShort(addDays(c.first, x)));

describe('the seed, as the signed renders draw it', () => {
  it.each([
    ['reit', '2026-02-03', ['03.02', '01.05', '27.07'], [0, 5], 4.41],
    ['energy', '2026-02-03', ['03.02', '30.04', '25.07'], [0, 2, 4], 1.48],
    ['ovdp8976', '2026-02-05', ['05.02', '17.08', '25.02'], [0, 10], 2.96],
    ['ovdp6475', '2026-06-02', ['02.06', '29.11', '27.05'], [0, 5, 10], 5.2],
  ])('%s begins on %s, prints %j, reads %j and ends on %s %%', (id, first, ticks, y, final) => {
    const c = line(SEED, id);
    expect(c.first).toBe(first);
    expect(dates(c)).toEqual(ticks);
    expect(c.axis.ticks).toEqual(y);
    expect(c.final).toBeCloseTo(final, 2);
    expect(c.rows[0].x).toBe(0);
    expect(c.rows[c.lastIdx].x).toBe(c.lastX);
    expect(c.rows).toHaveLength(c.lastIdx + 1);
  });

  it('draws a fund’s dashed path from 0 on the first day to the last point', () => {
    // The seed prices …REIT through 27.07 and the others through 25.07: each line ends on its own.
    for (const [id, expected, days] of [
      ['reit', 14, 174],
      ['energy', 10, 172],
    ] as const) {
      const c = line(SEED, id);
      expect(c.extension).toBeUndefined();
      expect(c.close).toBeUndefined();
      expect(c.end).toBe(c.lastX);
      expect(c.lastX).toBe(days);
      expect(c.reference).toMatchObject({ x0: 0, y0: 0, x1: days });
      expect(c.reference!.y1).toBeCloseTo((expected * days) / 365, 9);
    }
  });

  it('runs a bond on to the reference at its maturity, closed there, and draws no path', () => {
    for (const [id, x1, label] of [
      ['ovdp8976', 385, 17.298],
      ['ovdp6475', 359, 14.95],
    ] as const) {
      const c = line(SEED, id);
      expect(c.reference).toBeUndefined();
      expect(c.extension).toMatchObject({ x0: c.lastX, y0: c.final, x1 });
      expect(c.extension!.label).toBeCloseTo(label, 2);
      expect(c.extension!.y1).toBe(c.extension!.label);
      expect(c.close).toBe(x1);
      expect(c.end).toBe(x1);
    }
  });

  it('keeps the other assets as context, cut to the line’s first day', () => {
    const c = line(SEED, 'ovdp6475');
    expect(c.others.map((a) => a.id)).toEqual(['reit', 'energy', 'ovdp8976']);
    expect(c.rows[0].date).toBe('2026-06-02');
    expect(c.rows[0].reit).toBeTypeOf('number');
  });

  it('reads the stored rate for a bond, never a derived one', () => {
    const c = line(withAsset('ovdp8976', { expectedPct: 20 }), 'ovdp8976');
    expect(c.extension!.label).toBeCloseTo((20 * 385) / 365, 9);
  });
});

describe('a bond with nothing to run toward', () => {
  it.each([
    ['matured', 'ovdp6475', { maturity: '2026-07-01' }],
    [
      'matured before its first purchase',
      'ovdp6475',
      { maturity: '2026-07-01', firstPurchase: '2026-07-10' },
    ],
    ['running, but bought on or after maturity', 'ovdp8976', { firstPurchase: '2027-03-01' }],
    ['with no stored maturity', 'ovdp8976', { maturity: undefined }],
  ] as const)('%s: no extension, the axis ends on the last point', (_name, id, patch) => {
    const c = line(withAsset(id, patch), id);
    expect(c.extension).toBeUndefined();
    expect(c.close).toBeUndefined();
    expect(c.end).toBe(c.lastX);
    expect(c.reference).toBeUndefined();
  });
});

describe('a position sold out', () => {
  const soldOut = ledger('sold-out');

  it('stops a fund’s path on the last day the ledger held it, the line held at its proceeds', () => {
    const c = line(soldOut, 'energy');
    // Sold on 26.07.2026: the 25th is the last day it was held, the 27th the line's last point.
    expect(c.lastX).toBe(174);
    expect(c.reference!.x1).toBe(172);
    expect(c.reference!.x1).toBeLessThan(c.lastX);
    expect(c.reference!.y1).toBeCloseTo((10 * 172) / 365, 9);
    expect(c.rows[c.lastIdx].energy).toBe(c.final);
  });

  it('runs a bond on toward nothing', () => {
    const c = line(soldOut, 'ovdp8976');
    expect(c.extension).toBeUndefined();
    expect(c.close).toBeUndefined();
    expect(c.end).toBe(c.lastX);
  });
});

describe('an asset no snapshot prices', () => {
  it('has no line to draw, a new purchase included', () => {
    expect(chartOf(ledger('sold-and-unquoted'), 'fresh')).toEqual({ kind: 'none' });
  });
});
