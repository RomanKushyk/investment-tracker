// @vitest-environment jsdom
// The manual ref field's placeholder is the dictionary's, per language, and names no instrument:
// a holding's own ISIN or slug as an example reads as a binding to that holding.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { zodResolver } from '@hookform/resolvers/zod';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import { makeFormat } from '@quirenote/core/money';
import {
  assetFormSchema,
  type AssetFormInput,
  type AssetFormValues,
} from '@quirenote/core/schemas';
import { SEED_ASSETS } from '@quirenote/core/seed';
import type { YieldType } from '@quirenote/core/types';
import { en, uk } from '../../i18n/messages';
import { REPO } from '../../repo-root';
import { assetFormDefaults } from './asset-form';

// The language lives in a persisted store, which writes through on every change.
const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
// The date pickers ask which shell they are in; the phone one is enough here.
vi.stubGlobal('matchMedia', (query: string) => ({
  matches: false,
  media: query,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
  onchange: null,
}));
// The Inzhur picker's list is a `Scroller`, which Radix mounts even while the Select is closed.
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
afterAll(() => vi.unstubAllGlobals());

// No feed: the picker would only say "loading", and the manual path is the one under test.
vi.mock('../../hooks/useInzhurAssets', () => ({
  useInzhurAssets: () => ({
    data: undefined,
    lastGood: undefined,
    isFetching: false,
    isError: false,
    fetchAssets: () => Promise.resolve(),
  }),
}));

const { AssetFormFields } = await import('./AssetForm');
const { useSettings } = await import('../../state/settings');

afterEach(() => {
  cleanup();
  useSettings.setState({ language: 'uk' });
});

const HOLDINGS = [
  'reit',
  'energy',
  'ovdp8976',
  'ovdp6475',
  'inzhur-reit',
  'inzhur-energy',
  'UA4000238976',
  'UA4000236475',
];

function Harness({ yieldType, lang }: { yieldType: YieldType; lang: 'uk' | 'en' }) {
  const form = useForm<AssetFormInput, unknown, AssetFormValues>({
    resolver: zodResolver(assetFormSchema('create', lang)),
    defaultValues: {
      ...assetFormDefaults(makeFormat(lang)),
      yieldType,
      inzhur: { kind: yieldType === 'fixed_coupon' ? 'bond' : 'fund', ref: '' },
    },
  });
  return <AssetFormFields form={form} mode="create" layout="dialog" avatarColorKey="c1" />;
}

/** The ref input the manual path shows, reached the way a user reaches it. */
function manualRef(yieldType: YieldType, lang: 'uk' | 'en') {
  useSettings.setState({ language: lang });
  const dict = lang === 'uk' ? uk : en;
  render(<Harness yieldType={yieldType} lang={lang} />);
  fireEvent.click(screen.getByRole('button', { name: dict.asset.picker.toManual }));
  const label =
    yieldType === 'fixed_coupon' ? dict.asset.picker.bondManual : dict.asset.picker.fundManual;
  return screen.getByText(label).closest('label')!.querySelector('input')!;
}

describe('the manual ref field’s placeholder', () => {
  for (const lang of ['uk', 'en'] as const) {
    const dict = lang === 'uk' ? uk : en;

    it(`reads the dictionary’s bond example in ${lang}, naming no holding`, () => {
      const placeholder = manualRef('fixed_coupon', lang).placeholder;
      expect(placeholder).toBe(dict.asset.placeholder.bondRef);
      for (const name of HOLDINGS)
        expect(placeholder.toLowerCase()).not.toContain(name.toLowerCase());
    });

    it(`reads the dictionary’s fund example in ${lang}, naming no holding`, () => {
      const placeholder = manualRef('dividends', lang).placeholder;
      expect(placeholder).toBe(dict.asset.placeholder.fundRef);
      for (const name of HOLDINGS)
        expect(placeholder.toLowerCase()).not.toContain(name.toLowerCase());
    });
  }
});

// A bond's rate and dates copied from a real one read as that bond: the seed's dates and the
// reference table's coupon rates are the terms a placeholder must not repeat.
describe('the bond term placeholders', () => {
  const COUPON_RATES = [
    ...readFileSync(join(REPO, 'docs/reference/OVDP-COUPON-STRUCTURE.md'), 'utf8').matchAll(
      /^\| UA\d{10} \| \*\*([\d.]+) %\*\*/gm,
    ),
  ].map((m) => Number(m[1]));
  const SEED_DATES = SEED_ASSETS.flatMap((a) => [a.maturity, a.nextCoupon]).filter(
    (d): d is string => d !== undefined,
  );

  it('reads the reference table and the seed’s bond dates', () => {
    expect(COUPON_RATES.length).toBeGreaterThan(0);
    expect(SEED_DATES.length).toBeGreaterThan(0);
  });

  for (const lang of ['uk', 'en'] as const) {
    const { placeholder } = lang === 'uk' ? uk.asset : en.asset;
    const plain = (s: string) => s.replace(/\s/g, ' ');

    it(`repeats no real bond’s rate or the seed’s dates in ${lang}`, () => {
      expect(COUPON_RATES).not.toContain(Number(placeholder.couponRatePct.replace(',', '.')));
      const seedDates = SEED_DATES.map((d) => plain(makeFormat(lang).date(d)));
      expect(seedDates).not.toContain(plain(placeholder.maturity));
      expect(seedDates).not.toContain(plain(placeholder.nextCoupon));
    });
  }
});
