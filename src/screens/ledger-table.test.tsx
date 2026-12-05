// @vitest-environment jsdom
// The ledger on /transactions is one list at two widths (tables.md § Signed, wave 25's «Сума, ₴», and
// «Ledger at 360»): at md and up a table under the band the other four wear, a record being the
// `tbody` that holds its line and the lines under it, inside one tint; below md two-line rows, the
// whole label and the ✕ on line 1 and units · amount · date on line 2. Rendered through the real
// router over a fake of the user API, as a reader opens it.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createMemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { makeFormat } from '@quirenote/core/money';
import { buildSeedBackup } from '@quirenote/core/seed';
import { movesPosition, targetsAsset, type Asset, type Transaction } from '@quirenote/core/types';
import { RouterProvider } from '../__fixtures__/router';
import { fakeApi, type FakeApi } from '../__fixtures__/fake-api';
import { LEDGER_RADIUS } from '../components/ui/scroller-geometry';
import { en, uk } from '../i18n/messages';
import { shortLabel } from './daily-quotes/quotes';

const SEED = buildSeedBackup('2026-07-28T12:00:00');
const ASSETS = SEED.assets as Asset[];
// A Buy with a note, and a Buy dated past any real today, so its rows-ahead line is open.
const NOTED: Transaction = {
  id: '5eed0000-0000-4000-8000-0000000000a1',
  date: '2026-07-20',
  type: 'buy',
  assetId: ASSETS[0].id,
  amount: 1000,
  quantity: 10,
  note: 'Нотатка рядка',
};
const AHEAD: Transaction = {
  id: '5eed0000-0000-4000-8000-0000000000a2',
  date: '2099-01-01',
  type: 'buy',
  assetId: ASSETS[0].id,
  amount: 500,
  quantity: 5,
};
const LEDGER = [...(SEED.transactions as Transaction[]), NOTED, AHEAD];
// The seed's one row that carries a withholding.
const TAXED = LEDGER.find((tx) => tx.taxWithheld !== undefined)!;

let api: FakeApi;
vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => api.fetch(input, init));
vi.mock('sonner', () => ({
  Toaster: () => null,
  toast: Object.assign(vi.fn(), {
    error: vi.fn(),
    success: vi.fn(),
    info: vi.fn(),
    dismiss: vi.fn(),
  }),
}));
vi.mock('../components/charts/YieldLines', () => ({ YieldLines: () => null }));
vi.mock('../components/charts/BalancesArea', () => ({ BalancesArea: () => null }));
// jsdom scrolls nothing: the Scroller is told by the axes it was given and its viewport's classes.
vi.mock('../components/ui/Scroller', () => ({
  Scroller: ({
    children,
    orientation = 'vertical',
    className = '',
    radius,
  }: {
    children: ReactNode;
    orientation?: string;
    className?: string;
    radius?: number;
  }) => (
    <div data-scroller={orientation} data-viewport={className} data-radius={radius}>
      {children}
    </div>
  ),
}));

const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
vi.stubGlobal('__APP_VERSION__', '0.0.0');
// Desktop unless a test moves it, before the screen mounts.
const breakpoint = { desktop: true };
vi.stubGlobal('matchMedia', (query: string) => ({
  // A getter: the app holds one MediaQueryList and reads it on every render.
  get matches() {
    return query.includes('min-width') && breakpoint.desktop;
  },
  media: query,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
  onchange: null,
}));
vi.stubGlobal(
  'ResizeObserver',
  globalThis.ResizeObserver ??
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
);
afterAll(() => vi.unstubAllGlobals());

const { routes } = await import('../routes');
const { useSettings } = await import('../state/settings');

beforeEach(() => {
  api = fakeApi(
    { assets: ASSETS, transactions: LEDGER, prices: SEED.prices },
    { today: '2026-07-28' },
  );
});
afterEach(() => {
  cleanup();
  breakpoint.desktop = true;
});

type Language = 'uk' | 'en';

/** `/transactions` with the ledger's rows drawn, in the account's language. */
async function open(language: Language = 'uk') {
  api.settings = JSON.stringify({ language });
  const router = createMemoryRouter(routes, { initialEntries: ['/transactions'] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await waitFor(
    () => {
      expect(document.querySelector('main [aria-busy="true"]')).toBeNull();
      expect(document.querySelectorAll('[data-delete-row]')).toHaveLength(LEDGER.length);
      expect(useSettings.getState().language).toBe(language);
    },
    { timeout: 3_000 },
  );
}

const classes = (el: Element) => el.getAttribute('class')?.split(/\s+/) ?? [];
const has = (el: Element, ...want: string[]) =>
  expect(classes(el)).toEqual(expect.arrayContaining(want));
const record = (id: string) =>
  document.querySelector(`[data-delete-row="${id}"]`)!.closest('tbody')!;
const texts = (els: Iterable<Element>) => [...els].map((el) => el.textContent);

/** What the screen says for a row, derived from the row and the language, never read off the DOM. */
function expected(language: Language, tx: Transaction) {
  const d = language === 'en' ? en : uk;
  const f = makeFormat(language);
  const asset = ASSETS.find((a) => a.id === tx.assetId);
  const type =
    tx.type === 'interest_payout' ? d.transaction.recentCoupon : d.transaction.types[tx.type];
  const units = movesPosition(tx.type)
    ? tx.quantity === undefined
      ? '—'
      : f.units(tx.quantity)
    : undefined;
  return {
    label: `${type} · ${targetsAsset(tx.type) && asset ? shortLabel(asset) : d.transaction.portfolioRow}`,
    units,
    num: f.num(tx.amount),
    money: f.money(tx.amount),
    date: f.dateShort(tx.date),
    line2: [units, f.money(tx.amount), f.dateShort(tx.date)]
      .filter((s) => s !== undefined)
      .join(' · '),
    withheld:
      tx.taxWithheld === undefined
        ? undefined
        : d.transaction.withheldAndNet(
            f.signedMoney(-tx.taxWithheld),
            f.money(tx.amount - tx.taxWithheld),
          ),
  };
}

describe('the ledger at md and up', () => {
  it('is a table under one sticky band, in the signed columns', async () => {
    await open();
    const table = document.querySelector<HTMLTableElement>('main table');
    expect(table, 'the ledger is no table').not.toBeNull();
    has(table!.querySelector('thead')!, 'sticky', 'top-0');
    const heads = [...table!.querySelectorAll('thead th')];
    expect(texts(heads)).toEqual([
      `${uk.transaction.type} · ${uk.transaction.asset}`,
      uk.transaction.quantity,
      uk.transaction.amount,
      uk.transaction.date,
      uk.transaction.delete.aria,
    ]);
    for (const th of heads) {
      expect(th.getAttribute('scope')).toBe('col');
      has(th, 'bg-table-band', 'text-label-caps', 'uppercase');
    }
    // Units, amount and date sit right, over their figures.
    for (const th of heads.slice(1, 4)) has(th, 'text-right');
    // One record is one body, so every record is a group of its own.
    expect(table!.querySelectorAll(':scope > tbody')).toHaveLength(LEDGER.length);
  });

  it('keeps the band at its box top in a box of its own, on both axes', async () => {
    await open();
    const box = document.querySelector('main table')!.closest('[data-scroller]')!;
    expect(box.getAttribute('data-scroller')).toBe('both');
    expect(box.getAttribute('data-radius')).toBe(String(LEDGER_RADIUS));
    const viewport = box.getAttribute('data-viewport')!;
    // A control focused under the 36 px band scrolls clear of it (WCAG 2.4.11).
    expect(viewport).toContain('md:scroll-pt-9');
    expect(viewport).toContain('lg:max-h-[max(200px,calc(100dvh-var(--ledger-top');
  });

  it('draws the cells without ₴: the column head says it', async () => {
    await open();
    for (const row of document.querySelectorAll('main table tbody > tr:first-child')) {
      for (const cell of row.children) expect(cell.textContent).not.toContain('₴');
    }
    const want = expected('uk', NOTED);
    const cells = record(NOTED.id).querySelector('tr')!.children;
    expect(texts(cells)).toEqual([want.label, want.units, want.num, want.date, '']);
    // A deposit moves no position, so its units cell is empty rather than a dash.
    const deposit = LEDGER.find((tx) => tx.type === 'deposit')!;
    expect(record(deposit.id).querySelector('tr')!.children[1].textContent).toBe('');
  });

  it('puts the tax, the note and the rows-ahead line under their row, inside its tint', async () => {
    await open();
    for (const body of document.querySelectorAll('main table tbody')) {
      has(body, 'group/row');
      expect(body.querySelectorAll(':scope > tr')).toHaveLength(2);
    }
    const tint = ['group-nth-of-type-[even]/row:bg-ink/3', 'group-hover/row:bg-ink/5'];
    const under = (id: string) => {
      const [line, rest] = record(id).querySelectorAll(':scope > tr');
      for (const cell of line.children) has(cell, ...tint);
      expect(rest.children).toHaveLength(1);
      const cell = rest.children[0] as HTMLTableCellElement;
      // One cell across the four columns beside the ✕'s, which runs down past this row, so the
      // tint is one shape with the line above it and with the ✕'s cell.
      expect(cell.colSpan).toBe(4);
      has(cell, ...tint, 'rounded-bl-[9px]');
      expect(classes(cell)).not.toContain('rounded-b-[9px]');
      has(line.lastElementChild!, 'rounded-br-[9px]');
      return cell;
    };
    expect(under(TAXED.id).textContent).toContain(expected('uk', TAXED).withheld);
    expect(under(NOTED.id).textContent).toContain(NOTED.note);
    // The line that folds in below xl is under the row too, and open for a row dated ahead.
    const ahead = under(AHEAD.id);
    expect(ahead.querySelector('[class~="xl:hidden"]')).not.toBeNull();
    expect(ahead.textContent).toContain(uk.transaction.ahead);
    // From xl the chip follows the label's text, on the line.
    expect(record(AHEAD.id).querySelector('tr')!.children[0].textContent).toContain(
      uk.transaction.ahead,
    );
  });

  it('draws no line between records: the zebra tells them apart', async () => {
    await open();
    const parts = document.querySelectorAll('main table tbody, main table tr, main table td');
    // Every record's body, its two rows and its cells, so an empty read is no pass.
    expect(parts.length).toBeGreaterThan(LEDGER.length * 3);
    for (const el of parts) {
      expect(classes(el)).not.toContain('border-hairline');
      expect(classes(el)).not.toContain('border-t');
    }
  });

  it('asks across the whole line, and the record keeps its two rows', async () => {
    await open();
    // The ✕ is gone once it is pressed, so the record is held by its body.
    const body = record(NOTED.id);
    fireEvent.click(document.querySelector(`[data-delete-row="${NOTED.id}"]`)!);
    const [line, rest] = body.querySelectorAll(':scope > tr');
    expect(line.children).toHaveLength(1);
    expect((line.children[0] as HTMLTableCellElement).colSpan).toBe(5);
    expect(line.querySelector('[role="alert"]')).not.toBeNull();
    expect(body.querySelector('[data-delete-row]')).toBeNull();
    // The note is not shown under a question that replaces its row.
    expect(rest.textContent).toBe('');
  });
});

describe.each(['uk', 'en'] as const)('the ledger below md, in %s', (language) => {
  const rows = () => [...document.querySelectorAll<HTMLElement>('[data-ledger-row]')];
  const txOf = (row: Element) => {
    const id = row.querySelector('[data-delete-row]')!.getAttribute('data-delete-row');
    return LEDGER.find((tx) => tx.id === id)!;
  };

  it('is a list of rows, with no table', async () => {
    breakpoint.desktop = false;
    await open(language);
    expect(document.querySelector('main table')).toBeNull();
    expect(rows()).toHaveLength(LEDGER.length);
    const box = rows()[0].closest('[data-scroller]')!;
    expect(box.getAttribute('data-scroller')).toBe('vertical');
  });

  it('reads the whole label and the ✕ on line 1, and units · amount · date on line 2', async () => {
    breakpoint.desktop = false;
    await open(language);
    for (const row of rows()) {
      const want = expected(language, txOf(row));
      const label = row.querySelector<HTMLElement>('[data-ledger-label]')!;
      expect(label.textContent).toBe(want.label);
      // Nothing is cut: it wraps at any character instead of ending in an ellipsis.
      expect(classes(label)).not.toContain('truncate');
      expect(classes(label)).toContain('row-start-1');
      expect(classes(label)).toContain('[overflow-wrap:anywhere]');
      // The ✕ shares line 1 with the label.
      const glyph = row.querySelector('[data-delete-row]')!;
      expect(classes(glyph.closest('[class~="row-start-1"]')!)).toContain('row-start-1');
      expect(row.querySelector('[data-ledger-line2]')!.textContent).toBe(want.line2);
    }
    // One row spelled out, so the oracle above is not the only thing that says it.
    const deposit = rows().find((row) => txOf(row).type === 'deposit')!;
    const d = language === 'en' ? en : uk;
    expect(deposit.querySelector('[data-ledger-label]')!.textContent).toBe(
      `${d.transaction.types.deposit} · ${d.transaction.portfolioRow}`,
    );
    expect(deposit.querySelector('[data-ledger-line2]')!.textContent).toMatch(/^[^·]+ · [^·]+$/);
  });

  it('keeps the tax and the note under the two lines, inside the row', async () => {
    breakpoint.desktop = false;
    await open(language);
    const taxed = rows().find((row) => txOf(row).id === TAXED.id)!;
    expect(taxed.textContent).toContain(expected(language, TAXED).withheld);
    const noted = rows().find((row) => txOf(row).id === NOTED.id)!;
    expect(noted.textContent).toContain(NOTED.note);
    for (const row of rows()) {
      expect(classes(row)).not.toContain('border-hairline');
      expect(classes(row)).not.toContain('border-t');
    }
  });
});

describe('the ✕', () => {
  it('is a real 44 × 44 box below md', async () => {
    breakpoint.desktop = false;
    await open();
    const glyphs = [...document.querySelectorAll('[data-delete-row]')];
    expect(glyphs).toHaveLength(LEDGER.length);
    for (const glyph of glyphs)
      has(glyph, 'max-md:grid', 'max-md:size-11', 'max-md:place-items-center');
  });

  it('keeps its drawn 20 px at md and up, and its hit area is its record, top to bottom, 44 wide', async () => {
    await open();
    const glyphs = [...document.querySelectorAll('[data-delete-row]')];
    expect(glyphs).toHaveLength(LEDGER.length);
    for (const glyph of glyphs) {
      const cell = glyph.closest('td')!;
      const body = glyph.closest('tbody')!;
      // The cell runs down every row of its record, whatever lines sit under it, and the overlay
      // is sized against that cell, not against the 20 px button: a fixed inset would stop at the
      // line and leave the bottom of a taxed or noted record without a target.
      expect(cell.rowSpan).toBe(body.rows.length);
      has(cell, 'relative', 'align-top');
      // The 20 px box no longer sets the line's height, so the line holds its own 28: a plain
      // record stays the signed 36.
      for (const line of body.rows[0].cells) has(line, 'h-7');
      has(
        glyph,
        'p-1',
        'md:after:absolute',
        'md:after:inset-y-0',
        'md:after:right-0',
        'md:after:w-11',
        'md:after:content-[""]',
      );
      expect(classes(glyph)).not.toContain('relative');
      expect(classes(glyph).filter((c) => /^md:after:-?inset-y-[1-9]/.test(c))).toEqual([]);
    }
  });
});
