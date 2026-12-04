// @vitest-environment jsdom
// On /portfolio the asset's colour marks the asset and nothing else (portfolio-asset-mark.md
// § Signed, wave 34): a dot before the name at md and up, the record's avatar below, and a
// yield-type tag that wears no asset colour. Rendered through the real router over a fake of
// the user API, as a reader opens it.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, waitFor } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import { buildSeedBackup } from '@quirenote/core/seed';
import type { Asset, Transaction } from '@quirenote/core/types';
import { RouterProvider } from '../__fixtures__/router';
import { fakeApi } from '../__fixtures__/fake-api';
import { uk } from '../i18n/messages';

const SEED = buildSeedBackup('2026-07-28T12:00:00');
const api = fakeApi(
  {
    assets: SEED.assets as Asset[],
    transactions: SEED.transactions as Transaction[],
    prices: SEED.prices,
  },
  { today: '2026-07-28' },
);
vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => api.fetch(input, init));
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
afterEach(() => {
  cleanup();
  breakpoint.desktop = true;
});

const { routes } = await import('../routes');
const ASSETS = SEED.assets as Asset[];

async function portfolio(): Promise<void> {
  const router = createMemoryRouter(routes, { initialEntries: ['/portfolio'] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await waitFor(
    () => {
      expect(document.querySelector('main [aria-busy="true"]')).toBeNull();
      expect(tags().length).toBe(ASSETS.length);
    },
    { timeout: 3_000 },
  );
}

const classes = (el: Element) => el.getAttribute('class')?.split(/\s+/) ?? [];
const YIELD_WORDS = new Set<string>(Object.values(uk.asset.yieldShort));
/** Found by their words and their plate, so a tag that changed its colour is still a tag. */
const tags = () =>
  [...document.querySelectorAll('main span')].filter(
    (s) => classes(s).includes('inline-block') && YIELD_WORDS.has(s.textContent ?? ''),
  );

/** The asset's row: its `tr` at md and up, below it the smallest box holding its title and a tag. */
function rowOf(asset: Asset): Element {
  const head = [...document.querySelectorAll('main th[scope="row"], main h2')].find(
    (el) => el.textContent === asset.name,
  );
  expect(head, `${asset.name} is on the screen`).toBeDefined();
  if (head!.tagName === 'TH') return head!.closest('tr')!;
  let box: Element = head!;
  while (!tags().some((t) => box.contains(t))) box = box.parentElement!;
  return box;
}

const tagOf = (asset: Asset) => {
  const row = rowOf(asset);
  const tag = tags().find((t) => row.contains(t));
  expect(tag, `${asset.name} has a yield-type tag`).toBeDefined();
  return tag!;
};

// Every utility that paints with an asset slot, whatever the property.
const ASSET_PAINT = /^(?:bg|text|border|fill|stroke|ring)-c[1-8](?:-tint(?:-text)?|-label)?$/;
const painted = (el: Element) => classes(el).filter((c) => ASSET_PAINT.test(c));

describe.each([
  ['at md and up', true],
  ['below md', false],
])("/portfolio's asset mark, %s", (_, desktop) => {
  it('the yield-type tag wears no asset colour, and keeps its words', async () => {
    breakpoint.desktop = desktop;
    await portfolio();
    for (const asset of ASSETS) {
      const tag = tagOf(asset);
      expect(tag.textContent).toBe(uk.asset.yieldShort[asset.yieldType]);
      expect(painted(tag), `${asset.name}'s tag`).toEqual([]);
      expect(classes(tag)).toEqual(expect.arrayContaining(['bg-ink/6', 'text-ink']));
    }
  });

  // The whole screen, not the rows alone: the total, the facts, a record's footer and the cards.
  it('nothing else on the screen takes an asset colour', async () => {
    breakpoint.desktop = desktop;
    await portfolio();
    const marks = [...document.querySelectorAll('main *')].filter((el) => painted(el).length > 0);
    expect(marks.map(painted)).toEqual(
      ASSETS.map(({ colorKey }) =>
        desktop ? [`bg-${colorKey}`] : [`bg-${colorKey}-tint`, `text-${colorKey}-tint-text`],
      ),
    );
    for (const [i, asset] of ASSETS.entries()) expect(rowOf(asset).contains(marks[i])).toBe(true);
  });

  it("the asset's colour is on the asset: a dot before the name, or the record's avatar", async () => {
    breakpoint.desktop = desktop;
    await portfolio();
    for (const asset of ASSETS) {
      const row = rowOf(asset);
      const marks = [...row.querySelectorAll('*')].filter((el) => painted(el).length > 0);
      // One mark a row, in the asset's own slot; so no text takes an asset colour but the
      // avatar's letters on their own tint.
      expect(marks.map(painted), asset.name).toEqual([
        desktop
          ? [`bg-${asset.colorKey}`]
          : [`bg-${asset.colorKey}-tint`, `text-${asset.colorKey}-tint-text`],
      ]);
      if (desktop) {
        // The dot is inside the row header, before the name.
        const head = row.querySelector('th[scope="row"]')!;
        expect(head.contains(marks[0])).toBe(true);
        expect(
          marks[0].compareDocumentPosition(
            [...head.querySelectorAll('*'), head].find((el) =>
              [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent === asset.name),
            )!.lastChild!,
          ) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
      }
    }
  });
});
