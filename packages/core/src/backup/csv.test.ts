import { describe, expect, it } from 'vitest';

import {
  ASSET_CSV_COLUMNS,
  CSV_BOM,
  CSV_EOL,
  serializeAssetsCsv,
  serializeSnapshotsCsv,
  serializeTransactionsCsv,
  snapshotColumnHeader,
  TRANSACTION_CSV_COLUMNS,
} from './csv';
import type { Asset, Snapshot, Transaction } from '../types';

const REIT: Asset = {
  id: 'reit',
  name: 'Inzhur REIT',
  code: 'RE',
  colorKey: 'c1',
  yieldType: 'div_cap',
  expectedPct: 14,
  targetPct: 40,
  payoutSchedule: 'monthly',
  firstPurchase: '2026-02-03',
  createdAt: '2026-02-03T10:00:00',
};

const ENERGY: Asset = {
  id: 'energy',
  name: 'Inzhur Energy',
  code: 'EN',
  colorKey: 'c2',
  yieldType: 'capitalization',
  expectedPct: 10,
  targetPct: 40,
  payoutSchedule: 'none',
  firstPurchase: '2026-02-03',
  createdAt: '2026-02-03T10:00:01',
};

const ASSETS = [REIT, ENERGY];

// The 25.07 complete day + the PARTIAL 27.07 one, where Energy is pending and
// pending is never zero.
const SNAPSHOTS: Snapshot[] = [
  { date: '2026-07-25', quotes: { reit: 68629.36, energy: 60086.09 } },
  { date: '2026-07-27', quotes: { reit: 68702.1 }, savedAt: '2026-07-27T21:14:00' },
];

function lines(csv: string): string[] {
  expect(csv.startsWith(CSV_BOM)).toBe(true);
  expect(csv.endsWith(CSV_EOL)).toBe(true);
  return csv.slice(CSV_BOM.length).split(CSV_EOL).slice(0, -1);
}

/** A minimal RFC 4180 reader — the tests must not trust the writer's own rules. */
function readCsv(csv: string): string[][] {
  const text = csv.startsWith(CSV_BOM) ? csv.slice(CSV_BOM.length) : csv;
  const rows: string[][] = [[]];
  let field = '';
  let quoted = false;
  let i = 0;
  const push = () => {
    rows[rows.length - 1].push(field);
    field = '';
  };
  while (i < text.length) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i += 2;
        continue;
      }
      if (ch === '"') {
        quoted = false;
        i += 1;
        continue;
      }
      field += ch;
      i += 1;
      continue;
    }
    if (ch === '"') {
      quoted = true;
      i += 1;
      continue;
    }
    if (ch === ',') {
      push();
      i += 1;
      continue;
    }
    if (ch === '\r' && text[i + 1] === '\n') {
      push();
      rows.push([]);
      i += 2;
      continue;
    }
    field += ch;
    i += 1;
  }
  push();
  if (rows.at(-1)?.length === 1 && rows.at(-1)?.[0] === '') rows.pop();
  return rows;
}

describe('the CSV dialect (RFC 4180)', () => {
  it('prefixes a UTF-8 BOM and separates every record with CRLF', () => {
    const csv = serializeSnapshotsCsv(SNAPSHOTS, ASSETS);
    expect(csv.codePointAt(0)).toBe(0xfeff);
    expect(csv).toContain(CSV_EOL);
    expect(csv.replace(/\r\n/g, '')).not.toContain('\n'); // never a bare LF
    expect(lines(csv)).toHaveLength(3); // header + 2 dates
  });

  it('quotes a field containing a comma, doubles inner quotes, and keeps a newline inside quotes', () => {
    // ALL THREE HAZARDS IN ONE CELL, and `name` is where they can all occur: it is the
    // asset's only free text now that the reinvest policy has left the model, and a
    // separate fixture per hazard would prove nothing a combined one does not.
    const tricky: Asset = { ...REIT, id: 'tricky', name: 'Fund, "Inc."\nLtd' };
    const csv = serializeAssetsCsv([tricky]);
    expect(csv).toContain('"Fund, ""Inc.""\nLtd"');
    // A quoted newline must NOT end the record: two lines, not three.
    const rows = readCsv(csv);
    expect(rows).toHaveLength(2);
    expect(rows[1][1]).toBe('Fund, "Inc."\nLtd');
  });

  it('writes dot decimals with no thousands grouping and no currency symbol', () => {
    const csv = serializeSnapshotsCsv(SNAPSHOTS, ASSETS);
    expect(csv).toContain('2026-07-25,68629.36,60086.09');
    expect(csv).not.toContain('₴');
    expect(csv).not.toContain(' 702'); // no space thousands
    expect(csv).not.toContain('702,10'); // no comma decimals
  });

  it('pads money to 2 decimals but never loses precision beyond them', () => {
    const csv = serializeSnapshotsCsv(
      [{ date: '2026-08-01', quotes: { reit: 1, energy: 2.005 } }],
      ASSETS,
    );
    expect(lines(csv)[1]).toBe('2026-08-01,1.00,2.005');
  });

  it('writes quantities and percentages as they are', () => {
    const linked: Asset = {
      ...REIT,
      expectedPct: 16.4,
      inzhur: { kind: 'fund', ref: 'inzhur-reit', units: 6164 },
    };
    const row = readCsv(serializeAssetsCsv([linked]))[1];
    expect(row[5]).toBe('16.4');
    expect(row[15]).toBe('6164');
  });

  it.each(['c5', 'c6', 'c7', 'c8'] as const)(
    'writes the colour key %s verbatim in the colorKey column',
    (key) => {
      const row = readCsv(serializeAssetsCsv([{ ...REIT, colorKey: key }]))[1];
      expect(row[ASSET_CSV_COLUMNS.indexOf('colorKey')]).toBe(key);
    },
  );
});

describe('column orders (pinned contract)', () => {
  it('assets serialize LONG in the pinned order, optional fields as empty cells', () => {
    const rows = readCsv(serializeAssetsCsv(ASSETS));
    expect(rows[0]).toEqual([...ASSET_CSV_COLUMNS]);
    expect(rows[1]).toEqual([
      'reit',
      'Inzhur REIT',
      'RE',
      'c1',
      'div_cap',
      '14',
      '40',
      'monthly',
      '2026-02-03',
      '2026-02-03T10:00:00',
      '',
      '',
      '',
      '',
      '',
      '',
      // `couponRatePct`, APPENDED after `inzhurUnits` — the legacy `couponAmount` column
      // keeps its place further up so an existing spreadsheet's formulas hold.
      '',
    ]);
  });

  it('carries the coupon RATE, appended after the legacy columns', () => {
    const [, row] = readCsv(
      serializeAssetsCsv([{ ...ASSETS[0], yieldType: 'fixed_coupon', couponRatePct: 15.68 }]),
    );
    expect(row.at(-1)).toBe('15.68');
    // `plain`, not `money`: a rate is a percentage, and padding 15.68 to two decimals
    // is right by luck here and wrong for 16.
    expect(readCsv(serializeAssetsCsv([{ ...ASSETS[0], couponRatePct: 16 }]))[1].at(-1)).toBe('16');
  });

  it('transactions serialize LONG in the pinned order', () => {
    const tx: Transaction = {
      id: 'tx-0001',
      date: '2026-02-03',
      type: 'deposit',
      assetId: '',
      amount: 143176.37,
    };
    const rows = readCsv(serializeTransactionsCsv([tx]));
    expect(rows[0]).toEqual([...TRANSACTION_CSV_COLUMNS]);
    // A deposit moves no position, so both #31 columns are EMPTY — never 0, which
    // would read as "zero units bought" rather than "not applicable".
    expect(rows[1]).toEqual(['tx-0001', '2026-02-03', 'deposit', '', '143176.37', '', '', '', '']);
  });

  it('carries units and the per-unit price, unrounded (#31)', () => {
    const tx: Transaction = {
      id: 'tx-0002',
      date: '2026-08-10',
      type: 'reinvest',
      assetId: 'reit',
      amount: 484.36,
      quantity: 43.4785,
      unitPrice: 11.1389,
    };
    const [, row] = readCsv(serializeTransactionsCsv([tx]));
    // `money()` on the amount, `plain()` on both counts: a reinvestment buys a
    // fractional number of units, and padding that in the one column whose purpose is
    // exactness is how a unit total drifts.
    expect(row).toEqual([
      'tx-0002',
      '2026-08-10',
      'reinvest',
      'reit',
      '484.36',
      '43.4785',
      '11.1389',
      '',
      '',
    ]);
  });

  it('snapshots serialize WIDE: date, then one column per asset', () => {
    const rows = readCsv(serializeSnapshotsCsv(SNAPSHOTS, ASSETS));
    expect(rows[0]).toEqual(['date', 'Inzhur REIT (reit)', 'Inzhur Energy (energy)']);
    expect(snapshotColumnHeader(ENERGY)).toBe('Inzhur Energy (energy)');
  });

  it('an empty table exports a header-only file', () => {
    expect(lines(serializeAssetsCsv([]))).toEqual([ASSET_CSV_COLUMNS.join(',')]);
    expect(lines(serializeSnapshotsCsv([], []))).toEqual(['date']);
  });
});

describe('empty cell = pending, never 0', () => {
  it('writes an EMPTY cell for a pending quote and 0.00 for a real zero', () => {
    const csv = serializeSnapshotsCsv(
      [
        { date: '2026-07-27', quotes: { reit: 68702.1 } },
        { date: '2026-07-28', quotes: { reit: 68702.1, energy: 0 } },
      ],
      ASSETS,
    );
    expect(lines(csv)[1]).toBe('2026-07-27,68702.10,'); // pending → empty
    expect(lines(csv)[2]).toBe('2026-07-28,68702.10,0.00'); // zero → 0.00
  });

  it('reads only a quote the day itself holds, whatever the asset id', () => {
    // An id is any string a backup carried, and `constructor` is found on every object.
    const odd: Asset = { ...REIT, id: 'constructor' };
    const csv = serializeSnapshotsCsv([{ date: '2026-07-27', quotes: { reit: 1 } }], [odd]);
    expect(lines(csv)[1]).toBe('2026-07-27,');
  });
});

describe('the withholding and the note ride the export, APPENDED', () => {
  it('names both columns last, after the two #31 ones', () => {
    // A column order is what a spreadsheet someone already built formulas against
    // depends on, and there is no CSV importer to keep in step — so these are appended
    // and never inserted, exactly as `quantity` was. The one break that rule permits is
    // a column whose FIELD left the model: `source` went with the source of funds, and
    // every column after it shifted one place left.
    expect([...TRANSACTION_CSV_COLUMNS]).toEqual([
      'id',
      'date',
      'type',
      'assetId',
      'amount',
      'quantity',
      'unitPrice',
      'taxWithheld',
      'note',
    ]);
  });

  it('writes the withholding as MONEY and leaves both empty where absent', () => {
    const rows: Transaction[] = [
      {
        id: 'tx-0100',
        date: '2026-09-12',
        type: 'interest_payout',
        assetId: 'ovdp8976',
        amount: 467.46,
        taxWithheld: 65.44,
        note: 'Звірено з випискою',
      },
      {
        id: 'tx-0101',
        date: '2026-09-12',
        type: 'interest_payout',
        assetId: 'ovdp8976',
        amount: 100,
      },
    ];
    const [, taxed, plainRow] = readCsv(serializeTransactionsCsv(rows));
    expect(taxed.slice(-2)).toEqual(['65.44', 'Звірено з випискою']);
    // Empty, never 0 and never the word "none" — the same rule the two #31 columns
    // take: a zero here would read as a withholding of nothing rather than as none.
    expect(plainRow.slice(-2)).toEqual(['', '']);
  });

  it('quotes a note carrying a comma or a quote, per RFC 4180', () => {
    const tx: Transaction = {
      id: 'tx-0102',
      date: '2026-09-12',
      type: 'dividend_accrual',
      assetId: 'reit',
      amount: 100,
      note: 'Звірено, з "випискою"',
    };
    const [, row] = readCsv(serializeTransactionsCsv([tx]));
    expect(row[row.length - 1]).toBe('Звірено, з "випискою"');
  });
});

describe('a text cell never starts a formula (OWASP CSV Injection)', () => {
  // OWASP's list as code points, so this file does not share the writer's pattern:
  // = + - @, tab, CR, LF, and the full-width variants of the first four.
  const FORMULA_STARTS = [
    0x3d, 0x2b, 0x2d, 0x40, 0x09, 0x0d, 0x0a, 0xff1d, 0xff0b, 0xff0d, 0xff20,
  ].map((c) => String.fromCodePoint(c));

  // The number columns, named. Every other column is text, so one added later is
  // guarded without this list changing.
  const NUMBER_COLUMNS = new Set([
    'expectedPct',
    'targetPct',
    'couponAmount',
    'inzhurUnits',
    'couponRatePct',
    'amount',
    'quantity',
    'unitPrice',
    'taxWithheld',
  ]);

  const byColumn = (csv: string) => {
    const [header, row] = readCsv(csv);
    return Object.fromEntries(header.map((column, i) => [column, row[i]]));
  };

  const payout = (note: string): Transaction => ({
    id: 'tx-0200',
    date: '2026-09-30',
    type: 'interest_payout',
    assetId: 'ovdp8976',
    amount: 100,
    note,
  });

  it('writes an apostrophe before a note that starts with any of them', () => {
    for (const start of FORMULA_STARTS) {
      const label = `U+${start.codePointAt(0)!.toString(16).toUpperCase()}`;
      expect(byColumn(serializeTransactionsCsv([payout(`${start}1+2`)])).note, label).toBe(
        `'${start}1+2`,
      );
    }
  });

  it('leaves a number alone, so a negative amount stays a number in the same export', () => {
    // The same `-` in both cells: the note is text and is guarded, the amount is a
    // number and keeps its sign.
    const tx: Transaction = {
      ...payout('-5'),
      type: 'sell',
      amount: -500,
      quantity: -3,
      unitPrice: -166.67,
      taxWithheld: -1.5,
    };
    expect(byColumn(serializeTransactionsCsv([tx]))).toMatchObject({
      amount: '-500.00',
      quantity: '-3',
      unitPrice: '-166.67',
      taxWithheld: '-1.50',
      note: "'-5",
    });
    const asset: Asset = {
      ...REIT,
      expectedPct: -2.5,
      targetPct: -1,
      couponAmount: -120,
      couponRatePct: -16,
      inzhur: { kind: 'fund', ref: 'inzhur-reit', units: -6164 },
    };
    expect(byColumn(serializeAssetsCsv([asset]))).toMatchObject({
      expectedPct: '-2.5',
      targetPct: '-1',
      couponAmount: '-120.00',
      inzhurUnits: '-6164',
      couponRatePct: '-16',
    });
    expect(
      lines(serializeSnapshotsCsv([{ date: '2026-09-30', quotes: { reit: -68702.1 } }], [REIT]))[1],
    ).toBe('2026-09-30,-68702.10');
  });

  it('guards every text column, the snapshot header included, not only the note', () => {
    const at = '@x';
    // Enum and date fields too: the serializer writes whatever the store hands it.
    const asset = {
      id: at,
      name: at,
      code: at,
      colorKey: at,
      yieldType: at,
      expectedPct: 1,
      targetPct: 1,
      payoutSchedule: at,
      firstPurchase: at,
      createdAt: at,
      maturity: at,
      couponAmount: 1,
      nextCoupon: at,
      inzhur: { kind: at, ref: at, units: 1 },
      couponRatePct: 1,
    } as unknown as Asset;
    const tx = {
      id: at,
      date: at,
      type: at,
      assetId: at,
      amount: 1,
      quantity: 1,
      unitPrice: 1,
      taxWithheld: 1,
      note: at,
    } as unknown as Transaction;
    for (const cells of [
      byColumn(serializeAssetsCsv([asset])),
      byColumn(serializeTransactionsCsv([tx])),
    ]) {
      for (const [column, cell] of Object.entries(cells)) {
        expect(cell, column).toMatch(NUMBER_COLUMNS.has(column) ? /^1(\.00)?$/ : /^'@x$/);
      }
    }
    expect(
      readCsv(serializeSnapshotsCsv([{ date: at, quotes: {} }], [{ ...REIT, name: at }])),
    ).toEqual([
      ['date', `'${at} (reit)`],
      [`'${at}`, ''],
    ]);
  });

  it('writes an empty cell for an amount, asset id, name or quote that is missing or null', () => {
    // The export validates nothing, being the exit for a store the envelope refuses, so
    // a row can arrive with a field missing or null. *Persistence today*
    const legacy = { id: 'tx-0300', date: '2026-02-03', type: 'deposit' } as unknown as Transaction;
    expect(byColumn(serializeTransactionsCsv([legacy]))).toMatchObject({ assetId: '', amount: '' });
    const nameless = { ...REIT, name: null } as unknown as Asset;
    expect(byColumn(serializeAssetsCsv([nameless])).name).toBe('');
    const unquoted = [{ date: '2026-09-30', quotes: { reit: null } }] as unknown as Snapshot[];
    expect(lines(serializeSnapshotsCsv(unquoted, [REIT]))[1]).toBe('2026-09-30,');
  });

  it('guards a number column holding text: only a number at run time is exempt', () => {
    const asset = { ...REIT, expectedPct: '=x' } as unknown as Asset;
    expect(byColumn(serializeAssetsCsv([asset])).expectedPct).toBe("'=x");
    const tx = { ...payout('n'), amount: '@x', quantity: '-x' } as unknown as Transaction;
    expect(byColumn(serializeTransactionsCsv([tx]))).toMatchObject({
      amount: "'@x",
      quantity: "'-x",
    });
    const quoted = [{ date: '2026-09-30', quotes: { reit: '+x' } }] as unknown as Snapshot[];
    expect(lines(serializeSnapshotsCsv(quoted, [REIT]))[1]).toBe("2026-09-30,'+x");
  });

  it('never takes a value for a number cell by its shape, in a text or a number column', () => {
    const forged = { number: '=x' };
    const tx = { ...payout('n'), amount: forged, note: forged } as unknown as Transaction;
    expect(byColumn(serializeTransactionsCsv([tx]))).toMatchObject({
      amount: '[object Object]',
      note: '[object Object]',
    });
  });
});
