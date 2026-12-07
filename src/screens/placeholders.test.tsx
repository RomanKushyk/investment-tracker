// @vitest-environment jsdom
// What each screen holds before its read answers: a box for every size that is known, the static
// words in place, «—» for every figure, and nothing a person could act on. The placeholders are
// read by no screen reader but the one status line.
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render } from '@testing-library/react';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import { contentInset, LEDGER_RADIUS } from '../components/ui/scroller-geometry';
import { uk } from '../i18n/messages';

// Set before the stores load: they read `localStorage` as they do.
const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
vi.stubGlobal('matchMedia', (query: string) => ({
  matches: query.includes('min-width'),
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

const P = await import('./placeholders');
const { useSettings } = await import('../state/settings');

afterEach(() => {
  cleanup();
  useSettings.setState(useSettings.getInitialState(), true);
});

const SCREENS = {
  overview: P.OverviewPlaceholder,
  dailyQuotes: P.DailyQuotesPlaceholder,
  transactions: P.TransactionsPlaceholder,
  yield: P.YieldPlaceholder,
  balances: P.BalancesPlaceholder,
  payouts: P.PayoutsPlaceholder,
  attributes: P.AttributesPlaceholder,
  seasonality: P.SeasonalityPlaceholder,
  portfolio: P.PortfolioPlaceholder,
  allocation: P.AllocationPlaceholder,
} as const;

function mount(name: keyof typeof SCREENS) {
  const Screen = SCREENS[name];
  const view = render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Screen />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return view.container;
}

describe.each(Object.keys(SCREENS) as (keyof typeof SCREENS)[])('the %s placeholder', (name) => {
  it('is one busy screen, and holds its boxes', () => {
    const root = mount(name);
    const busy = root.querySelectorAll('[aria-busy="true"]');
    expect(busy).toHaveLength(1);
    expect(busy[0].querySelectorAll('[data-placeholder]').length).toBeGreaterThan(0);
  });

  it('hides every block and every «—» from assistive technology, and pulses each block', () => {
    const root = mount(name);
    const blocks = [...root.querySelectorAll('[data-placeholder]')];
    expect(blocks.length).toBeGreaterThan(0);
    for (const block of blocks) {
      expect(block.getAttribute('aria-hidden')).toBe('true');
      expect(block.className).toContain('animate-pulse');
    }
    const dashes = [...root.querySelectorAll('[data-dash]')];
    for (const dash of dashes) {
      expect(dash.getAttribute('aria-hidden')).toBe('true');
      expect(dash.textContent).toBe('—');
    }
  });

  // The title's `tabindex="-1"` takes focus from a route change alone, never from a Tab.
  it('holds nothing a person could act on: no period control, Edit, Add, ✕, link or field', () => {
    const root = mount(name);
    const actionable = root.querySelectorAll(
      'a, button, input, select, textarea, [tabindex]:not([tabindex="-1"]), [role="button"], [role="tab"], [role="switch"], [role="combobox"], [role="radio"]',
    );
    expect([...actionable].map((e) => e.outerHTML)).toEqual([]);
  });

  it('says nothing aloud: the status line is the layout’s, and no placeholder carries one', () => {
    const root = mount(name);
    expect(root.querySelector('[role="status"], [aria-live]')).toBeNull();
  });

  it('keeps its screen’s title as the one h1', () => {
    const root = mount(name);
    expect([...root.querySelectorAll('h1')].map((h) => h.textContent)).toEqual([
      uk.screen[name].title,
    ]);
  });
});

describe('what a placeholder keeps of its screen', () => {
  // The screen title and section headings stay while it loads (loading-and-compositions.md).
  it('Overview keeps its three section headings', () => {
    const root = mount('overview');
    const o = uk.analytics.overview;
    expect([...root.querySelectorAll('h2')].map((h) => h.textContent)).toEqual([
      o.figures,
      o.assets,
      o.payouts,
    ]);
  });

  it('Overview keeps the label of every card and reads «—» for each figure', () => {
    const root = mount('overview');
    const text = root.textContent ?? '';
    for (const label of [
      uk.analytics.overview.totalCapital,
      uk.analytics.overview.capitalGain,
      uk.analytics.overview.totalReturnNet,
      uk.analytics.overview.depositedReinvested,
      uk.analytics.overview.freeCash,
      uk.analytics.overview.assets,
      uk.analytics.overview.nextPayouts,
      uk.analytics.overview.rebalanceHint,
      uk.analytics.overview.incomeReceived,
    ]) {
      expect(text).toContain(label);
    }
    expect(root.querySelectorAll('[data-dash]').length).toBeGreaterThanOrEqual(10);
  });

  // L2 (`loading-and-compositions.md` § Signed): the hero at its real size, its rate line's bar
  // under the change, its area a block of its size; then the four tiles.
  it('Overview holds the hero: the figure and the change as «—», the rate line under them, the area a block', () => {
    const root = mount('overview');
    const hero = root.querySelector('[data-hero]')!;
    expect(hero).not.toBeNull();
    const [text, area] = [...hero.children];
    const [label, row, rate] = [...text.children];
    expect(label.textContent).toBe(uk.analytics.overview.totalCapital);
    // The figure and the change, on their row.
    expect(row.querySelectorAll('[data-dash]')).toHaveLength(2);
    expect(rate.querySelectorAll('[data-dash]')).toHaveLength(1);
    expect(area.getAttribute('data-placeholder')).toBe('chart');
    expect(area.className).toContain('h-[110px]');
    // The rate is the view's, so nothing is known of it before the view answers.
    const subtitle = root.querySelector('p')!.textContent;
    expect(subtitle).toMatch(/ · \d{2}\.\d{2}\.\d{4}$/);
    expect(subtitle).not.toMatch(/курс|₴\/\$/);
  });

  // L2: each held «Активи» row carries its value line's block, at the line's size and r6 (H3).
  it('Overview holds a line block in each «Активи» row, at the signed sizes', () => {
    const root = mount('overview');
    const heading = [...root.querySelectorAll('h2')].find(
      (h) => h.textContent === uk.analytics.overview.assets,
    )!;
    const held = heading.nextElementSibling!.querySelectorAll('[data-placeholder-row]');
    expect(held).toHaveLength(3);
    for (const row of held) {
      const blocks = row.querySelectorAll('[data-placeholder="line"]');
      expect(blocks).toHaveLength(1);
      const classes = blocks[0].className.split(/\s+/);
      for (const c of [
        'h-[22px]',
        'w-24',
        'max-md:h-5',
        'max-md:w-14',
        'rounded-[6px]',
        'hidden',
        'max-md:block',
        '@min-[600px]:block',
      ]) {
        expect(classes).toContain(c);
      }
      expect(blocks[0].closest('.\\@container')).not.toBeNull();
      // Below md the figure's bar wraps under the label and the line, as the real row folds.
      expect(row.className).toContain('max-md:flex-wrap');
    }
  });

  it('Overview holds four tiles under «Показники», and the capital is not one of them', () => {
    const root = mount('overview');
    const o = uk.analytics.overview;
    const heading = [...root.querySelectorAll('h2')].find((h) => h.textContent === o.figures)!;
    const tiles = [...heading.nextElementSibling!.children];
    expect(tiles.map((t) => t.firstElementChild!.textContent)).toEqual([
      o.capitalGain,
      o.totalReturnNet,
      o.depositedReinvested,
      o.freeCash,
    ]);
  });

  // Wave 23 L2 (`loading-and-compositions.md` § Signed): «Дохідність» draws the toggle and the small
  // multiples as blocks, four panels as its render does, each chart a block of its size at r6.
  it('Yield holds the toggle’s block and one chart block per panel at r6', () => {
    const root = mount('yield');
    const toggle = root.querySelectorAll('[data-placeholder="toggle"]');
    expect(toggle).toHaveLength(1);
    // Sized by the toggle's own words, unseen, so it fits either language.
    const sizer = toggle[0].parentElement!.querySelector('[aria-hidden="true"].invisible')!;
    expect(sizer.textContent).toBe(
      uk.analytics.yield.viewSeparate + uk.analytics.yield.viewCombined,
    );
    const blocks = root.querySelectorAll('[data-placeholder="chart"]');
    expect(blocks).toHaveLength(4);
    for (const b of blocks) {
      const classes = b.className.split(/\s+/);
      expect(classes).toContain('h-[170px]');
      expect(classes.filter((c) => c.startsWith('rounded'))).toEqual(['rounded-[6px]']);
    }
  });

  // The words are the table's own, so the header does not swap them when the read arrives.
  it('Yield heads its basis columns as the period names them', () => {
    const heads = (period: 'all' | '3m') => {
      useSettings.setState({ period });
      const root = mount('yield');
      const got = [...root.querySelectorAll('thead th')].map((th) => th.textContent);
      cleanup();
      return got;
    };
    expect(heads('3m')).toEqual(
      expect.arrayContaining([uk.analytics.periodBase, uk.analytics.deltaPeriod]),
    );
    expect(heads('all')).toEqual(
      expect.arrayContaining([uk.analytics.invested, uk.analytics.deltaTotal]),
    );
  });

  // Wave 23 L2 (`loading-and-compositions.md` § Signed): a chart is a block of its size at r6, not
  // the concentric 2 (*Shape system*).
  it('Balances holds the capital chart as one block of its size at r6', () => {
    const blocks = mount('balances').querySelectorAll('[data-placeholder="chart"]');
    expect(blocks).toHaveLength(1);
    const classes = blocks[0].className.split(/\s+/);
    expect(classes).toContain('h-[260px]');
    expect(classes.filter((c) => c.startsWith('rounded'))).toEqual(['rounded-[6px]']);
  });

  it('Payouts holds the column chart as one block of its size at r6', () => {
    const blocks = mount('payouts').querySelectorAll('[data-placeholder="chart"]');
    expect(blocks).toHaveLength(1);
    const classes = blocks[0].className.split(/\s+/);
    expect(classes).toContain('h-[240px]');
    expect(classes.filter((c) => c.startsWith('rounded'))).toEqual(['rounded-[6px]']);
  });

  it('Seasonality holds the column chart as one block of its size at r6', () => {
    const blocks = mount('seasonality').querySelectorAll('[data-placeholder="chart"]');
    expect(blocks).toHaveLength(1);
    const classes = blocks[0].className.split(/\s+/);
    expect(classes).toContain('h-[230px]');
    expect(classes.filter((c) => c.startsWith('rounded'))).toEqual(['rounded-[6px]']);
  });

  // L2 again: «Розподіл» holds the tall bar, not the retired ring, above its list's rows.
  it('Allocation holds the tall bar as one 28 px block at r6, above the rows, and no round block', () => {
    const root = mount('allocation');
    const blocks = root.querySelectorAll('[data-placeholder="chart"]');
    expect(blocks).toHaveLength(1);
    const classes = blocks[0].className.split(/\s+/);
    expect(classes).toContain('h-7');
    expect(classes.filter((c) => c.startsWith('rounded'))).toEqual(['rounded-[6px]']);
    const card = blocks[0].parentElement!;
    expect(card.querySelectorAll('[data-placeholder-row]')).toHaveLength(3);
    expect(root.querySelector('[data-placeholder].rounded-full')).toBeNull();
  });

  // tables.md § Signed, Q2: the day's rows are one glass card of rows, each nested at r16 inside its
  // 8 px and every second tinted, so the read's answer moves neither the card nor a row.
  it('Daily quotes holds its rows as three nested rows in one glass card', () => {
    // A quote's slot is the element that holds its avatar block.
    const slots = [...mount('dailyQuotes').querySelectorAll('[data-placeholder="avatar"]')].map(
      (avatar) => avatar.parentElement!,
    );
    expect(slots).toHaveLength(3);
    for (const slot of slots) expect(slot.hasAttribute('data-placeholder-row')).toBe(true);
    const cards = new Set(slots.map((slot) => slot.parentElement));
    expect(cards.size).toBe(1);
    const [card] = cards;
    expect(card!.className.split(/\s+/)).toEqual(
      expect.arrayContaining(['glass', 'rounded-3xl', 'p-2']),
    );
    for (const slot of slots) {
      const classes = slot.className.split(/\s+/);
      expect(classes).toEqual(
        expect.arrayContaining(['rounded-2xl', 'even:bg-ink/3', 'h-[76px]', 'max-md:h-[128px]']),
      );
      expect(classes).not.toContain('glass');
    }
  });

  it('Transactions keeps the form’s title and holds its fields as one block', () => {
    const root = mount('transactions');
    expect(root.querySelectorAll('[data-placeholder="fields"]')).toHaveLength(1);
    expect(root.textContent).toContain(uk.transaction.title);
  });

  // The ledger's rows stand its Scroller's content inset in, at every width, so the skeleton pads
  // by the same figure and nothing jumps sideways when the read answers.
  it('Transactions holds its ledger rows at the ledger Scroller’s content inset', () => {
    const rows = mount('transactions').querySelector<HTMLElement>(
      '[data-placeholder-row].h-9',
    )!.parentElement!;
    const inset = `${contentInset(LEDGER_RADIUS)}px`;
    const padded = rows.closest<HTMLElement>('[style*="padding"]');
    expect(padded?.style.paddingLeft).toBe(inset);
    expect(padded?.style.paddingRight).toBe(inset);
    expect(rows.className).not.toMatch(/\bpx-|max-md:px-/);
  });

  // The ledger below md is two-line rows (tables.md «Ledger at 360»), so the skeleton holds each as
  // two bars on two lines at that row's height, and the read's answer moves nothing.
  it('Transactions holds its ledger rows as two-line rows below md, with no row line', () => {
    const rows = [...mount('transactions').querySelectorAll<HTMLElement>('[data-placeholder-row]')];
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      const classes = row.className.split(/\s+/);
      for (const c of ['max-md:flex-col', 'max-md:items-start', 'max-md:h-[60px]']) {
        expect(classes, c).toContain(c);
      }
      expect(row.querySelectorAll('[data-placeholder="bar"]')).toHaveLength(2);
      expect(classes).not.toContain('border-t');
      expect(classes).not.toContain('first:border-t-0');
      expect(classes).not.toContain('border-hairline');
    }
  });

  // The table skeletons pad by the card's 22, and `TableBox` reaches the card's edge and scrolls
  // at the card's radius: they line up only while that Scroller's content inset is the same 22.
  it('the table skeletons’ card padding is the table Scroller’s content inset', () => {
    expect(contentInset(24)).toBe(22);
  });

  it('every list is three rows', () => {
    for (const name of ['overview', 'payouts', 'portfolio', 'allocation', 'balances'] as const) {
      const rows = mount(name).querySelectorAll('[data-placeholder-row]');
      expect(rows.length, name).toBeGreaterThanOrEqual(3);
      expect(rows.length % 3, name).toBe(0);
      cleanup();
    }
  });

  // attributes-chart.md § Signed, the loading placeholder.
  it('Attributes holds each item as its avatar circle, two text bars, the hero, the period row and the chart', () => {
    const root = mount('attributes');
    const items = [...root.querySelectorAll('[data-placeholder="avatar"]')].map((avatar) =>
      avatar.closest('.glass')!,
    );
    expect(items).toHaveLength(3);
    for (const card of items) {
      const blocks = [...card.querySelectorAll<HTMLElement>('[data-placeholder]')];
      expect(blocks.map((b) => b.dataset.placeholder)).toEqual([
        'avatar',
        'bar',
        'bar',
        'hero',
        'bar',
        'chart',
      ]);
      const [avatar, , , hero, row, chart] = blocks;
      expect(avatar.className).toContain('size-11');
      expect(avatar.className).toContain('rounded-full');
      expect(hero.className).toContain('h-9');
      expect(row.style.width).toBe('30%');
      expect(row.parentElement!.style.height).toBe('22px');
      expect(chart.className).toContain('h-[120px]');
      expect(chart.className).toContain('rounded-[6px]');
      expect(card.querySelector('[data-placeholder="track"]')).toBeNull();
    }
  });
});
