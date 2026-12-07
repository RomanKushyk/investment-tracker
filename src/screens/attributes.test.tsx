// @vitest-environment jsdom
// /attributes draws each asset as wave 7's item with wave 35's chart (attributes-chart.md §
// Signed): a header that says what it is, one hero figure, the asset's yield chart where the bar
// was, and its facts in a fixed order. The chart's own anatomy is held in `attribute-chart.test.tsx`;
// what is held here is what the screen hands it and the facts the bar's values moved into.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render } from '@testing-library/react';
import { cloneElement, type ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { SERIES } from '@quirenote/core/colors';
import { makeFormat } from '@quirenote/core/money';
import type { Asset, ColorKey, Transaction } from '@quirenote/core/types';
import type { AttributeCard, MarketCard } from '@quirenote/core/view/attributes';
import type { SeriesBody, ViewBody } from '@quirenote/core/view/serve';
import { TEST_LEDGERS } from '@quirenote/core/view/test-ledgers';
import { yieldValueLabel } from '../components/charts/yield-axis';
import { seriesQuery, viewKey } from '../hooks/queries';
import { uk } from '../i18n/messages';
import { ASSET_SLOTS } from '../__fixtures__/palette';
import { seriesOf, viewOf, type AllTables } from '../__fixtures__/stored-view';

// No feed is held, so no bond solves a YTM: each shows its stored rate.
vi.mock('../hooks/useInzhurAssets', () => ({
  useInzhurAssets: () => ({ data: undefined, lastGood: undefined }),
}));
vi.mock('../lib/api', () => ({ repo: {} }));
// jsdom lays nothing out, so the container hands its chart a fixed size instead of measuring one.
vi.mock('recharts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('recharts')>()),
  ResponsiveContainer: ({
    children,
  }: {
    children: ReactElement<{ width?: number; height?: number }>;
  }) => cloneElement(children, { width: 300, height: 120 }),
}));

const seed = TEST_LEDGERS.find((l) => l.name === 'seed')!.input;
const SEED: AllTables = {
  assets: seed.assets,
  snapshots: seed.snapshots,
  transactions: seed.transactions,
};
// The seed's own day: …8976 has 212 days to go, …6475 303, as the signed renders print.
const TODAY = '2026-07-28';
const f = makeFormat('uk');
const a = uk.analytics.attributes;
const pct = yieldValueLabel(f);
// The app prints a no-break space before «%»; the figures below are written with a plain one.
const plain = (s: string | null | undefined) => (s ?? '').replace(/\u00a0/g, ' ');

beforeAll(() => {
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
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(cleanup);

const withAsset = (id: string, patch: Partial<Asset>): AllTables => ({
  ...SEED,
  assets: SEED.assets.map((x) => (x.id === id ? { ...x, ...patch } : x)),
});

/** The served body with one market card's figures replaced, for the states the seed never reaches. */
function withMarket(body: ViewBody, id: string, patch: Partial<MarketCard>): ViewBody {
  const cards = body.view.attributes.cards.map((c): AttributeCard =>
    c.asset.id === id && c.kind === 'market' ? { ...c, ...patch } : c,
  );
  return { ...body, view: { ...body.view, attributes: { cards } } };
}

/** The curve is a read of its own: a `null` series is one that has not answered yet. */
async function mount(body: ViewBody, series: SeriesBody | null = seriesOf(SEED, 'all', TODAY)) {
  const { Attributes } = await import('./Attributes');
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(viewKey, body);
  if (series !== null) client.setQueryData(seriesQuery('all').queryKey, series);
  const { container } = render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Attributes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return container;
}

/** The screen over ledgers as a test composes them, the curve built from the same tables. */
const mountTables = (tables: AllTables) =>
  mount(viewOf(tables, TODAY), seriesOf(tables, 'all', TODAY));

function item(root: HTMLElement, id: string) {
  const el = root.querySelector<HTMLElement>(`[data-asset="${id}"]`);
  if (!el) throw new Error(`no item for ${id}`);
  return {
    el,
    hero: el.querySelector<HTMLElement>('[data-hero]')!,
    caption: el.querySelector<HTMLElement>('[data-hero-caption]')!.textContent,
    chart: el.querySelector<HTMLElement>('[data-attr-chart]'),
    value: el.querySelector('[data-attr-chart-value]')?.textContent,
    /** The run-on toward maturity and a fund's path alike: the only dashed strokes the chart draws. */
    dashes: el.querySelectorAll('[data-attr-chart] [stroke-dasharray="4 4"]').length,
    note: el.querySelector('[data-fact-note]')?.textContent,
    facts: [...el.querySelectorAll('dt')].map((d) => d.textContent),
    fact: (label: string) =>
      [...el.querySelectorAll('dt')].find((d) => d.textContent === label)?.nextElementSibling
        ?.textContent,
  };
}

describe('the header', () => {
  it('says what each asset is, with no tag, and keeps a long name whole in its title', async () => {
    const root = await mount(viewOf(SEED, TODAY));
    const reit = item(root, 'reit').el;
    expect(reit.textContent).toContain(a.kindFund(uk.asset.yieldLong.div_cap));
    expect(item(root, 'ovdp8976').el.textContent).toContain(
      a.kindBond(uk.asset.yieldLong.fixed_coupon),
    );
    const name = reit.querySelector('h2')!;
    expect(name.className).toContain('truncate');
    expect(name.getAttribute('title')).toBe('Inzhur REIT');
    expect(reit.querySelector('.size-\\[44px\\]'), 'the 44 px avatar').not.toBeNull();
  });
});

// The served return is a FRACTION, as `/yield` serves it; the expected return is in percent.
describe("a fund's hero and chart", () => {
  const fund = (patch: Partial<MarketCard>) =>
    mount(withMarket(viewOf(SEED, TODAY), 'reit', patch)).then((r) => item(r, 'reit'));

  it('leads with the actual annual return, in pos, captioned «Фактична (річна)» alone', async () => {
    const reit = await fund({ actualAnnualized: 0.093, shortBasis: false });
    expect(reit.hero.textContent).toContain(f.pct(0.093, 1));
    expect(reit.hero.textContent).toContain(uk.analytics.perYear);
    expect(reit.hero.querySelector('.text-pos')).not.toBeNull();
    expect(reit.caption).toBe(a.actualCaption);
    expect(reit.caption).not.toContain(f.pctPlain(14));
  });

  it('greys the figure on a short basis', async () => {
    const reit = await fund({ actualAnnualized: 0.093, shortBasis: true });
    expect(reit.hero.querySelector('.text-muted')?.textContent).toBe(f.pct(0.093, 1));
    expect(reit.hero.querySelector('.text-pos')).toBeNull();
  });

  it('prints a negative return in neg and still draws its chart', async () => {
    const reit = await fund({ actualAnnualized: -0.021, shortBasis: false });
    expect(reit.hero.querySelector('.text-neg')?.textContent).toBe(f.pct(-0.021, 1));
    expect(reit.caption).toBe(a.actualCaption);
    expect(reit.chart!.querySelector('.recharts-line')).not.toBeNull();
  });

  it('reads «—» with no actual return yet and says so in the caption, the chart drawn all the same', async () => {
    const reit = await fund({ actualAnnualized: undefined, shortBasis: false });
    expect(reit.hero.textContent).toContain('—');
    expect(reit.caption).toBe(a.actualNotYet);
    expect(reit.chart!.querySelector('.recharts-line')).not.toBeNull();
  });
});

describe("a bond's hero and maturity", () => {
  it('leads with the YTM at purchase', async () => {
    const bond = item(await mount(viewOf(SEED, TODAY)), 'ovdp8976');
    expect(bond.hero.textContent).toContain(f.pctPlain(16.4));
    expect(bond.hero.textContent).toContain(uk.analytics.perYear);
    expect(bond.caption).toBe(a.ytmAtPurchase);
  });

  it('puts the maturity beside the date with the days to go under it', async () => {
    const root = await mount(viewOf(SEED, TODAY));
    // 28.07.2026 → 25.02.2027 is 212 days; → 27.05.2027, 303.
    const b8976 = item(root, 'ovdp8976');
    expect(b8976.fact(a.maturity)).toBe(f.date('2027-02-25') + a.daysLeft(212));
    expect(b8976.note).toBe('ще 212 днів');
    const b6475 = item(root, 'ovdp6475');
    expect(b6475.fact(a.maturity)).toBe(f.date('2027-05-27') + a.daysLeft(303));
    expect(b6475.note).toBe('ще 303 дні');
  });

  it('runs the line on toward a running bond’s maturity', async () => {
    const root = await mount(viewOf(SEED, TODAY));
    expect(item(root, 'ovdp8976').dashes).toBe(1);
    expect(item(root, 'ovdp6475').dashes).toBe(1);
  });

  it('reads «погашено» over the date once matured, its coupon facts «—», and runs nothing on', async () => {
    const root = await mountTables(withAsset('ovdp6475', { maturity: '2026-07-01' }));
    const bond = item(root, 'ovdp6475');
    expect(bond.fact(a.maturity)).toBe(f.date('2026-07-01') + a.matured);
    expect(bond.note).toBe('погашено');
    expect(bond.fact(a.coupon)).toBe('—');
    expect(bond.fact(a.nextCoupon)).toBe('—');
    expect(bond.dashes).toBe(0);
  });

  it('reads «погашено» for a matured bond whose first purchase is after maturity, and runs nothing on', async () => {
    const root = await mountTables(
      withAsset('ovdp6475', { maturity: '2026-07-01', firstPurchase: '2026-07-10' }),
    );
    const bond = item(root, 'ovdp6475');
    expect(bond.note).toBe('погашено');
    expect(bond.dashes).toBe(0);
  });

  it('keeps the days to go for a bond bought on or after its maturity, and runs nothing on', async () => {
    for (const firstPurchase of ['2027-02-25', '2027-03-01']) {
      const root = await mountTables(withAsset('ovdp8976', { firstPurchase }));
      const bond = item(root, 'ovdp8976');
      expect(bond.note, firstPurchase).toBe(a.daysLeft(212));
      expect(bond.dashes, firstPurchase).toBe(0);
      cleanup();
    }
  });

  it('reads «—» for no stored maturity, runs nothing on, and says nothing of a date not given', async () => {
    const root = await mountTables(withAsset('ovdp8976', { maturity: undefined }));
    const bond = item(root, 'ovdp8976');
    expect(bond.fact(a.maturity)).toBe('—');
    expect(bond.note).toBeUndefined();
    expect(bond.dashes).toBe(0);
    expect(bond.el.textContent).not.toContain('не вказана');
  });
});

describe('the item’s chart', () => {
  it('draws a chart where the bar was, between the hero and the facts', async () => {
    const root = await mount(viewOf(SEED, TODAY));
    const { el, hero } = item(root, 'ovdp8976');
    const chart = el.querySelector('[data-attr-chart]');
    expect(chart, 'the item draws its chart').not.toBeNull();
    expect(hero.parentElement!.compareDocumentPosition(chart!)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(chart!.compareDocumentPosition(el.querySelector('dl')!)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(root.querySelector('[data-bar], [data-fill], [data-tick]')).toBeNull();
  });

  it('leaves no progress bar on the screen', async () => {
    const root = await mount(viewOf(SEED, TODAY));
    expect(root.querySelectorAll('[data-bar], [data-fill], [data-tick]')).toHaveLength(0);
    const inkTracks = [...root.querySelectorAll('*')].filter((el) =>
      (el.getAttribute('class') ?? '').includes('bg-ink/8'),
    );
    expect(inkTracks).toHaveLength(0);
  });

  it.each(ASSET_SLOTS)('draws the own line in slot %s’s colour', async (slot) => {
    const key = slot as ColorKey;
    const root = await mountTables(withAsset('ovdp8976', { colorKey: key }));
    const strokes = [...item(root, 'ovdp8976').el.querySelectorAll('.recharts-line-curve')].map(
      (c) => [c.getAttribute('stroke'), c.getAttribute('stroke-width')],
    );
    expect(strokes).toContainEqual([SERIES[key].main, '2']);
  });
});

// The chart ends on the value /yield's «Від початку» table and «Окремо» end on, for the same asset.
describe('the final figure', () => {
  const rows = viewOf(SEED, TODAY).view.periods.all.yield.rows;

  it.each([
    ['reit', '+4,41 %'],
    ['energy', '+1,48 %'],
    ['ovdp8976', '+2,96 %'],
    ['ovdp6475', '+5,20 %'],
  ])('%s ends on /yield’s Δ: %s', async (id, printed) => {
    const root = await mount(viewOf(SEED, TODAY));
    const row = rows.find((r) => r.asset.id === id)!;
    const delta = pct(row.deltaTotal! * 100);
    expect(item(root, id).value).toBe(delta);
    expect(plain(delta)).toBe(printed);

    // «Окремо»'s panel for the same asset, over the same curve, ends on the same figure.
    const { YieldPanels } = await import('../components/charts/YieldPanels');
    const body = viewOf(SEED, TODAY);
    const panels = render(
      <YieldPanels data={seriesOf(SEED, 'all', TODAY).series} assets={body.assets} />,
    );
    const title = panels.container.querySelector(`[data-yield-panel="${id}"] [data-panel-title]`)!;
    expect(title.lastElementChild!.textContent).toBe(delta);
  });
});

describe('an asset no snapshot prices yet', () => {
  // A new fund bought on 20.07.2026; no snapshot quotes it.
  const FRESH: Asset = {
    id: 'fresh',
    name: 'Fresh fund',
    code: 'FR',
    colorKey: 'c2',
    yieldType: 'capitalization',
    expectedPct: 12,
    targetPct: 0,
    payoutSchedule: 'none',
    firstPurchase: '2026-07-20',
    createdAt: '2026-07-20T10:00:00',
  };
  const buy: Transaction = {
    id: 'bf',
    date: '2026-07-20',
    type: 'buy',
    assetId: 'fresh',
    amount: 5000,
    quantity: 500,
  };

  it('keeps its row with «—» and says when the line starts, with no chart drawn', async () => {
    const root = await mountTables({
      ...SEED,
      assets: [...SEED.assets, FRESH],
      transactions: [...SEED.transactions, buy],
    });
    const fresh = item(root, 'fresh');
    const row = fresh.el.querySelector('[data-attr-chart-row]')!;
    expect(row.firstElementChild!.textContent).toBe(a.since(f.date('2026-07-20')));
    expect(fresh.value).toBe('—');
    expect(fresh.el.querySelector('[data-attr-chart-empty]')!.textContent).toBe(a.lineNotYet);
    expect(fresh.el.querySelector('.recharts-surface')).toBeNull();
    // The others around it still draw theirs.
    expect(item(root, 'reit').el.querySelector('.recharts-surface')).not.toBeNull();
  });
});

describe('a curve that has not answered yet', () => {
  it('draws no chart and keeps the item’s box, so nothing moves when it lands', async () => {
    const root = await mount(viewOf(SEED, TODAY), null);
    for (const id of ['reit', 'energy', 'ovdp8976', 'ovdp6475']) {
      const { el, chart } = item(root, id);
      expect(chart).toBeNull();
      const hole = [...el.children].find((c) => (c as HTMLElement).style.height === '142px');
      expect(hole, `the 142 px box of ${id}`).toBeDefined();
    }
  });
});

describe('the facts', () => {
  it('read in the signed order, and none repeats the hero or the chart’s row', async () => {
    const root = await mount(viewOf(SEED, TODAY));
    const fund = [a.payoutSchedule, a.targetShare, a.expected];
    const bond = [a.coupon, a.targetShare, a.nextCoupon, a.maturity];
    expect(item(root, 'reit').facts).toEqual(fund);
    expect(item(root, 'energy').facts).toEqual(fund);
    expect(item(root, 'ovdp8976').facts).toEqual(bond);
    expect(item(root, 'ovdp6475').facts).toEqual(bond);
  });

  it('prints a fund’s stored expected return', async () => {
    const root = await mount(viewOf(SEED, TODAY));
    expect(plain(item(root, 'reit').fact(a.expected))).toBe('14,0 %');
    expect(plain(item(root, 'energy').fact(a.expected))).toBe('10,0 %');
  });
});
