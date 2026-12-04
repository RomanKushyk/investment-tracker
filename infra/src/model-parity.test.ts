// `@quirenote/core/types` is INDEPENDENT of the schema until W7. This test covers the
// seam that independence leaves: names, nullability and enum values. The leading
// primary-key column is checked more strongly by its sibling `user-schema.test.ts`.
//
// IT LIVES ON THIS SIDE OF THE SEAM, not in the package, and that is the whole reason the
// package can state it imports nothing but itself: the edge runs one way only. Here it is an
// ordinary infra test reaching for the domain layer, like every other one.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getTableColumns } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { REPO } from '../../src/repo-root';
import { asset } from '../schema/user';
import { userDb } from './__fixtures__/pglite';
import { COLOR_KEYS } from '@quirenote/core/colors';
import type { Asset, TxType } from '@quirenote/core/types';
import type { PGlite } from '@electric-sql/pglite';

// From THIS file, never from `process.cwd()` — a cwd-relative read is a silent pass the
// moment anything runs vitest from somewhere else.
const SQL = readFileSync(join(REPO, 'infra/migrations/003_user_schema.sql'), 'utf8');

/** The quoted values inside a named `CHECK (... IN (...))` in the generated SQL. */
function checkValues(constraint: string): string[] {
  const m = new RegExp(`"?${constraint}"?[^(]*CHECK\\s*\\([^)]*IN\\s*\\(([^)]*)\\)`, 'i').exec(SQL);
  if (!m) throw new Error(`no CHECK named ${constraint} in the generated SQL`);
  return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
}

// Every TxType must name its spec counterpart. `Record<TxType, …>` is the point:
// adding a ninth type to core/types.ts fails the BUILD here, before this test can
// quietly compare two sets that both forgot it. REMOVING one fails here too, which
// is what coupled the retirement of `tax` to the DDL.
const SPEC_NAME = {
  buy: 'buy',
  sell: 'sell',
  deposit: 'deposit',
  withdrawal: 'withdrawal',
  dividend_accrual: 'dividend_payout',
  interest_payout: 'interest_payout',
  reinvest: 'reinvest',
  redemption: 'redemption',
} satisfies Record<TxType, string>;

// The keys of T that are NOT optional — TS includes `undefined` in `T[K]` for an
// optional K, so this is the trick `SPEC_NAME` plays with `TxType`, applied to
// `Asset`'s own required/optional split.
type RequiredKeys<T> = { [K in keyof T]-?: undefined extends T[K] ? never : K }[keyof T];

// `Asset`'s ten required fields, mapped to the schema property that stores each
// one. `satisfies Record<RequiredKeys<Asset>, …>` means a new required `Asset`
// field fails the BUILD here, before this test can quietly go on checking only the
// fields it already knew about. `colorKey` is the one non-trivial mapping: the app's
// enum becomes the schema's palette index, `colorSlot`.
const REQUIRED_ASSET_COLUMNS = {
  id: 'id',
  name: 'name',
  code: 'code',
  colorKey: 'colorSlot',
  yieldType: 'yieldType',
  expectedPct: 'expectedPct',
  targetPct: 'targetPct',
  payoutSchedule: 'payoutSchedule',
  firstPurchase: 'firstPurchase',
  createdAt: 'createdAt',
} satisfies Record<RequiredKeys<Asset>, keyof typeof asset>;

describe('the schema agrees with the app model', () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await userDb();
  });

  it('accepts every TxType the app can produce, under the spec name', () => {
    expect(new Set(checkValues('transaction_type_ck'))).toEqual(new Set(Object.values(SPEC_NAME)));
  });

  it('makes required app fields NOT NULL', () => {
    const columns = getTableColumns(asset);
    for (const [field, columnKey] of Object.entries(REQUIRED_ASSET_COLUMNS)) {
      const column = columns[columnKey as keyof typeof columns];
      expect(column, `asset has no column named ${columnKey}`).toBeDefined();
      expect(column.notNull, `${field} (${columnKey}) must be NOT NULL`).toBe(true);
    }
  });

  it('bounds color_slot by the real palette', async () => {
    // The bound the migrated schema enforces, read from the catalogue: a bound above
    // `COLOR_KEYS.length` admits an unpainted chart series, silently.
    const { rows } = await db.query<{ def: string }>(
      `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
        WHERE conname = 'asset_color_slot_ck'`,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].def).toContain(`color_slot < ${COLOR_KEYS.length})`);
  });
});
