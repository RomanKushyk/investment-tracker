// The picker's option rows, derived from the trimmed live fixture
// (core/inzhur/__fixtures__/assets-sample.json): funds inzhur-reit /
// inzhur-energy, bonds UA4000238976 (24.03.2027) / UA4000236475 (27.09.2028).
import { describe, expect, it } from 'vitest';

import { makeFormat } from '@quirenote/core/money';
import { uk } from '../../i18n/messages';

import { parseAssetsFeed } from '@quirenote/core/inzhur/parse';
import fixture from '@quirenote/core/inzhur/__fixtures__/assets-sample.json';
import { assetFromForm, assetPatchFromForm } from '@quirenote/core/asset-builder';
import { assetFormSchema } from '@quirenote/core/schemas';
import type { Asset } from '@quirenote/core/types';
import { assetFormDefaults, inzhurRefOptions } from './asset-form';

// The formatter is a parameter now (Contract 0), so these fixtures bind it
// to Ukrainian — the language whose forms these expectations were written in
// and still are: dd.MM.yyyy dates, comma decimals.
const f = makeFormat('uk');
// The whole fixture is Ukrainian — formatter and dictionary together, so the
// dates and the words agree. Mixing them was how the reminder tests ended up
// asserting a combination neither language produces.
const t = uk;

const entries = parseAssetsFeed(fixture).entries;

describe('inzhurRefOptions', () => {
  it('lists funds as title + slug hint, valued by slug', () => {
    expect(inzhurRefOptions(entries, 'fund', '', f, t)).toEqual([
      { value: 'inzhur-reit', label: 'Inzhur REIT', hint: 'inzhur-reit' },
      { value: 'inzhur-energy', label: 'Inzhur Energy', hint: 'inzhur-energy' },
    ]);
  });

  it('appends NO synthetic row for a ref that differs only in case', () => {
    // Comparing with `===` showed one fund TWICE, differing only in case, while
    // `matchAssets` treated the two as one instrument all along.
    //
    // The other half of the fix lives in `AssetForm`, and removing the synthetic
    // row without it renders the PLACEHOLDER over a value that is set: see the
    // canonicalising effect there for why.
    expect(inzhurRefOptions(entries, 'fund', 'INZHUR-REIT', f, t)).toHaveLength(2);
    expect(inzhurRefOptions(entries, 'fund', '  inzhur-reit  ', f, t)).toHaveLength(2);
    // A ref the feed genuinely does not carry still gets its row.
    expect(inzhurRefOptions(entries, 'fund', 'inzhur-unknown', f, t)).toHaveLength(3);
  });

  it('lists bonds as ISIN + maturity hint, valued by ISIN', () => {
    expect(inzhurRefOptions(entries, 'bond', '', f, t)).toEqual([
      { value: 'UA4000238976', label: 'UA4000238976', hint: 'погашення 24.03.2027' },
      { value: 'UA4000236475', label: 'UA4000236475', hint: 'погашення 27.09.2028' },
    ]);
  });

  it('keeps an already-linked ref selectable when the feed lacks it', () => {
    const options = inzhurRefOptions(entries, 'bond', ' UA9999999999 ', f, t);
    expect(options.at(-1)).toEqual({ value: 'UA9999999999', label: 'UA9999999999' });
    expect(options).toHaveLength(3);
  });

  it('does not duplicate a ref the feed already carries', () => {
    expect(inzhurRefOptions(entries, 'fund', 'inzhur-reit', f, t)).toHaveLength(2);
  });

  it('drops the title hint when the feed has no title, and never crashes on an empty feed', () => {
    const untitled = parseAssetsFeed([
      { slug: 'inzhur-x', assetDetails: { prices: { sellUAH: 1 } } },
    ]).entries;
    expect(inzhurRefOptions(untitled, 'fund', '', f, t)).toEqual([
      { value: 'inzhur-x', label: 'inzhur-x' },
    ]);
    expect(inzhurRefOptions([], 'bond', '', f, t)).toEqual([]);
  });
});

describe('assetFormDefaults round-trips through the schema in BOTH languages', () => {
  // The prefill is FORMATTED (Contract 0) and the schema parses that same string
  // back, so the two have to agree in every language.
  //
  // What this guards is that THE LEGACY UNIT COUNT DOES NOT REACH THE FORM. It
  // survives in the store only because nothing writes it back, so the moment it
  // round-trips it is one bad parse from being destroyed — English formats 6164
  // as "6,164", and a parser reading that comma as a decimal point stores 6.164,
  // collapsing the value by three orders of magnitude.
  const linked = {
    id: 'reit',
    name: 'Inzhur REIT',
    code: 'RE',
    colorKey: 'c1',
    yieldType: 'div_cap',
    expectedPct: 14,
    targetPct: 40,
    payoutSchedule: 'monthly',
    firstPurchase: '2026-02-03',
    inzhur: { kind: 'fund', ref: 'inzhur-reit', units: 6164 },
  } as const;

  for (const lang of ['uk', 'en'] as const) {
    it(`carries the link without its legacy units in ${lang}`, () => {
      const defaults = assetFormDefaults(makeFormat(lang), linked as never);
      expect(defaults.inzhur).toEqual({ kind: 'fund', ref: 'inzhur-reit' });
      const parsed = assetFormSchema('edit', lang).safeParse(defaults);
      expect(parsed.success, JSON.stringify(defaults.inzhur)).toBe(true);
      expect(parsed.success && parsed.data.inzhur).toEqual({
        kind: 'fund',
        ref: 'inzhur-reit',
      });
    });

    // The two percent fields ride the same formatted path, so they join the test
    // that exists because of it. A fractional target is the case the seed cannot
    // show.
    it(`keeps a fractional percent in ${lang}`, () => {
      // `fmt`, not `f`: the module binds `f` to Ukrainian for the whole file, and
      // shadowing it here made the `en` iteration one deletion away from
      // silently asserting Ukrainian output.
      const fmt = makeFormat(lang);
      const asset = { ...linked, expectedPct: 16.4, targetPct: 17.5 };
      const defaults = assetFormDefaults(fmt, asset as never);
      expect(defaults.targetPct).toBe(lang === 'uk' ? '17,5' : '17.5');
      expect(defaults.expectedPct).toBe(lang === 'uk' ? '16,4' : '16.4');
      const parsed = assetFormSchema('edit', lang).safeParse(defaults);
      expect(parsed.success, JSON.stringify(defaults)).toBe(true);
      expect(parsed.success && parsed.data.targetPct).toBe(17.5);
      expect(parsed.success && parsed.data.expectedPct).toBe(16.4);
    });

    it(`writes a whole percent without a decimal tail in ${lang}`, () => {
      // `f.num` would render "40,00" here and `f.pctPlain` "40,0 %" — the first
      // is noise in an editable field, the second puts a unit inside a field
      // whose label already carries one.
      const defaults = assetFormDefaults(makeFormat(lang), linked as never);
      expect(defaults.targetPct).toBe('40');
      expect(defaults.expectedPct).toBe('14');
    });
  }

  it('survives a three-decimal percent, which is where `units` lost a factor of 1000', () => {
    // uk writes 6.164 as «6,164», the same text English writes 6164 as — so the
    // prefill only survives an untouched Save because its own language reads it.
    const defaults = assetFormDefaults(makeFormat('uk'), {
      ...linked,
      expectedPct: 6.164,
    } as never);
    expect(defaults.expectedPct).toBe('6,164');
    const parsed = assetFormSchema('edit', 'uk').safeParse(defaults);
    expect(parsed.success && parsed.data.expectedPct).toBe(6.164);
  });

  it('does not round what the user stored', () => {
    // `pctPlain` rounds to one decimal, so a stored 7,25 would come back as
    // 7,3 and an untouched Save would silently rewrite it.
    const defaults = assetFormDefaults(makeFormat('uk'), { ...linked, targetPct: 7.25 } as never);
    expect(defaults.targetPct).toBe('7,25');
    const parsed = assetFormSchema('edit', 'uk').safeParse(defaults);
    expect(parsed.success && parsed.data.targetPct).toBe(7.25);
  });
});

// The asset dialog asks for the colour («Колір»), while the default stays derived: the cycled
// slot. A quick-create asks nothing, so its form holds no key and the builder cycles at submit.
describe('the colour', () => {
  const stored: Asset = {
    id: 'a1',
    name: 'Gold bond',
    code: 'GB',
    colorKey: 'c6',
    yieldType: 'capitalization',
    expectedPct: 14,
    targetPct: 40,
    payoutSchedule: 'monthly',
    firstPurchase: '2026-02-03',
    createdAt: '2026-02-03T10:00:00.000Z',
  };
  const filled = { name: 'Gold bond', code: 'gb', expectedPct: '14', targetPct: '40' };
  const parse = (input: ReturnType<typeof assetFormDefaults>, mode: 'create' | 'edit') => {
    const parsed = assetFormSchema(mode, 'uk').safeParse(input);
    if (!parsed.success) throw new Error(JSON.stringify(parsed.error.issues));
    return parsed.data;
  };

  it('starts a new asset on the slot the cycle gives the next one', () => {
    expect(assetFormDefaults(f, undefined, 4).colorKey).toBe('c5');
    expect(assetFormDefaults(f, undefined, 9).colorKey).toBe('c2');
  });

  it('leaves the key out of a form that is not told a count, so the builder cycles', () => {
    const defaults = assetFormDefaults(f);
    expect(defaults.colorKey).toBeUndefined();
    const created = assetFromForm(parse({ ...defaults, ...filled }, 'create'), '2026-08-01', 5);
    expect(created.colorKey).toBe('c6');
  });

  it('saves a new asset with the colour the field holds, not the cycled one', () => {
    const defaults = assetFormDefaults(f, undefined, 4);
    const created = assetFromForm(
      parse({ ...defaults, ...filled, colorKey: 'c7' }, 'create'),
      '2026-08-01',
      4,
    );
    expect(created.colorKey).toBe('c7');
    expect(
      assetFromForm(parse({ ...defaults, ...filled }, 'create'), '2026-08-01', 4).colorKey,
    ).toBe('c5');
  });

  it('opens an edit on the stored colour, and an untouched save keeps it', () => {
    const defaults = assetFormDefaults(f, stored);
    expect(defaults.colorKey).toBe('c6');
    expect(assetPatchFromForm(parse(defaults, 'edit'), stored).colorKey).toBe('c6');
  });

  it('patches the colour the field holds', () => {
    const values = parse({ ...assetFormDefaults(f, stored), colorKey: 'c7' }, 'edit');
    expect(assetPatchFromForm(values, stored).colorKey).toBe('c7');
  });

  // An explicit `undefined` is sent as `null`, which deletes a key the store requires.
  it('never puts an absent colour into the patch', () => {
    const values = parse({ ...assetFormDefaults(f, stored), colorKey: undefined }, 'edit');
    expect('colorKey' in assetPatchFromForm(values, stored)).toBe(false);
  });

  it('refuses a key outside the eight', () => {
    const bad = { ...assetFormDefaults(f, stored), colorKey: 'c9' };
    expect(assetFormSchema('edit', 'uk').safeParse(bad).success).toBe(false);
  });
});
