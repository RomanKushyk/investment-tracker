// Figures come from the trimmed live fixture in `core/inzhur/__fixtures__`.
import { describe, expect, it } from 'vitest';

import { matchAssets, parseAssetsFeed, type InzhurMatch } from '@quirenote/core/inzhur/parse';
import type { Asset, QuoteOrigin } from '@quirenote/core/types';
import fixture from '@quirenote/core/inzhur/__fixtures__/assets-sample.json';
import {
  answerFreshness,
  feedFreshness,
  fetchButtonState,
  isTyped,
  latestFetchedAt,
  linkedCount,
  offerVisible,
  provenanceChip,
  reconcileFetched,
  sameQuote,
} from './fetch-quotes';

const feed = parseAssetsFeed(fixture);

function asset(id: string, inzhur?: Asset['inzhur']): Asset {
  return {
    id,
    name: id,
    code: 'XX',
    colorKey: 'reit',
    yieldType: 'capitalization',
    expectedPct: 0,
    targetPct: 0,
    payoutSchedule: 'none',
    firstPurchase: '2026-02-03',
    createdAt: '2026-02-03T00:00:00',
    ...(inzhur === undefined ? {} : { inzhur }),
  };
}

const reit = asset('reit', { kind: 'fund', ref: 'inzhur-reit', units: 6164 });
const energy = asset('energy', { kind: 'fund', ref: 'inzhur-energy', units: 9 });
const bond = asset('ovdp8976', { kind: 'bond', ref: 'UA4000238976', units: 15 });
const manual = asset('manual');

const matches: InzhurMatch[] = matchAssets([reit, energy, bond], feed, {}).linked;
const FETCH: QuoteOrigin = { source: 'fetch', at: '2026-08-04T10:05:00.000Z' };
const CACHE: QuoteOrigin = { source: 'cache', at: '2026-07-25T10:05:00.000Z' };

describe('sameQuote — the equality guard', () => {
  it('accepts the table format the fetch itself writes', () => {
    expect(sameQuote('68 660,18', 68660.18, 'uk')).toBe(true);
    expect(sameQuote('68660.18', 68660.18, 'uk')).toBe(true);
  });

  it('rejects a different number, an unparseable draft and an absent one', () => {
    expect(sameQuote('68 660,19', 68660.18, 'uk')).toBe(false);
    expect(sameQuote('15 90', 15907.45, 'uk')).toBe(false);
    expect(sameQuote('', 1, 'uk')).toBe(false);
    expect(sameQuote(undefined, 1, 'uk')).toBe(false);
  });

  it('compares at kopeck precision (float noise never creates an offer)', () => {
    expect(sameQuote('60 082,96', 9 * 6675.8848, 'uk')).toBe(true);
  });

  it('reads the draft under the user language before comparing', () => {
    // Read under the wrong grammar the guard answers about a different number, and
    // the screen either hides an offer that should stand or raises one over nothing.
    expect(sameQuote('1,240', 1.24, 'uk')).toBe(true);
    expect(sameQuote('1,240', 1240, 'uk')).toBe(false);
    expect(sameQuote('1,240', 1240, 'en')).toBe(true);
  });
});

describe('isTyped / offerVisible', () => {
  it('counts a non-empty draft without an origin as the user’s own', () => {
    expect(isTyped({ raw: '60 100,00', origin: undefined })).toBe(true);
    expect(isTyped({ raw: '   ', origin: undefined })).toBe(false);
    expect(isTyped({ raw: undefined, origin: undefined })).toBe(false);
    expect(isTyped({ raw: '68 660,18', origin: FETCH })).toBe(false);
  });

  it('shows an offer only over a differing typed value', () => {
    expect(offerVisible({ raw: '60 100,00', origin: undefined }, 60082.96, 'uk')).toBe(true);
    expect(offerVisible({ raw: '60 082,96', origin: undefined }, 60082.96, 'uk')).toBe(false);
    expect(offerVisible({ raw: '', origin: undefined }, 60082.96, 'uk')).toBe(false);
    // A machine-filled row is refilled, never offered.
    expect(offerVisible({ raw: '60 000,00', origin: FETCH }, 60082.96, 'uk')).toBe(false);
  });

  it('shows a stale offer on an empty or machine-filled row too, unless it holds that number', () => {
    expect(offerVisible({ raw: undefined, origin: undefined }, 60082.96, 'uk', true)).toBe(true);
    expect(offerVisible({ raw: '60 000,00', origin: FETCH }, 60082.96, 'uk', true)).toBe(true);
    expect(offerVisible({ raw: '60 100,00', origin: undefined }, 60082.96, 'uk', true)).toBe(true);
    expect(offerVisible({ raw: '60 082,96', origin: CACHE }, 60082.96, 'uk', true)).toBe(false);
  });
});

describe('provenanceChip', () => {
  it('never chips an unlinked row', () => {
    expect(provenanceChip(false, { raw: '68 660,18', origin: FETCH })).toBeUndefined();
  });

  it('never chips an empty linked row', () => {
    expect(provenanceChip(true, { raw: undefined, origin: undefined })).toBeUndefined();
    expect(provenanceChip(true, { raw: ' ', origin: undefined })).toBeUndefined();
  });

  it('maps origin → token: fetch = auto, cache = stale, none = manual', () => {
    expect(provenanceChip(true, { raw: '68 660,18', origin: FETCH })).toEqual({
      chip: 'auto',
      at: FETCH.at,
    });
    expect(provenanceChip(true, { raw: '15 852,60', origin: CACHE })).toEqual({
      chip: 'stale',
      at: CACHE.at,
    });
    expect(provenanceChip(true, { raw: '60 100,00', origin: undefined })).toEqual({
      chip: 'manual',
    });
  });
});

describe('reconcileFetched — the G5 decision', () => {
  it('fills every empty linked row with units × sellUAH', () => {
    expect(reconcileFetched(matches, {}, {}, 'uk')).toEqual({
      fills: [
        { assetId: 'reit', value: 68660.18 },
        { assetId: 'energy', value: 60082.96 },
        { assetId: 'ovdp8976', value: 15865.05 },
      ],
      offers: [],
      negative: [],
      noCount: [],
    });
  });

  it('offers instead of overwriting a value the user typed', () => {
    const { fills, offers } = reconcileFetched(matches, { energy: '60 100,00' }, {}, 'uk');
    expect(fills.map((f) => f.assetId)).toEqual(['reit', 'ovdp8976']);
    expect(offers).toEqual([{ assetId: 'energy', value: 60082.96 }]);
  });

  it('refills a row a previous fetch filled (it is not the user’s value)', () => {
    const { fills, offers } = reconcileFetched(
      matches,
      { reit: '68 000,00', energy: '60 000,00' },
      { reit: FETCH, energy: CACHE },
      'uk',
    );
    expect(fills.map((f) => f.assetId)).toEqual(['reit', 'energy', 'ovdp8976']);
    expect(offers).toEqual([]);
  });

  it('neither fills nor offers when the typed value already equals the fetched one', () => {
    const { fills, offers } = reconcileFetched(matches, { ovdp8976: '15 865,05' }, {}, 'uk');
    expect(fills.map((f) => f.assetId)).toEqual(['reit', 'energy']);
    expect(offers).toEqual([]);
  });

  it('NAMES a linked row with no count from any source, instead of skipping it silently', () => {
    // The third state, unreachable before it: the link carries no `units` and the
    // ledger has no quantities for the asset, so it is not in `incompleteLedgers`
    // either. The fetch used to report success, fill every other row, and leave this
    // one empty forever with nothing said anywhere.
    const fresh = asset('fresh', { kind: 'fund', ref: 'inzhur-reit' });
    const { linked } = matchAssets([fresh], feed, {});
    const out = reconcileFetched(linked, {}, {}, 'uk');
    expect(out.fills).toEqual([]);
    expect(out.offers).toEqual([]);
    expect(out.noCount).toEqual(['fresh']);
    // NOT the negative list — that one means the ledger holds something impossible,
    // and this one means it holds nothing yet.
    expect(out.negative).toEqual([]);
  });

  it('ignores assets the feed does not carry (matchAssets never lists them)', () => {
    const gone = asset('gone', { kind: 'bond', ref: 'UA9999999999', units: 1 });
    const { linked } = matchAssets([gone, manual], feed, {});
    expect(reconcileFetched(linked, {}, {}, 'uk')).toEqual({
      fills: [],
      offers: [],
      negative: [],
      noCount: [],
    });
  });
});

describe('linkedCount', () => {
  it('counts only linked assets', () => {
    expect(linkedCount([reit, energy, bond, manual])).toBe(3);
    expect(linkedCount([manual])).toBe(0);
    expect(linkedCount([])).toBe(0);
  });
});

describe('latestFetchedAt', () => {
  it('takes the later instant and tolerates absences', () => {
    expect(latestFetchedAt(CACHE.at, FETCH.at)).toBe(FETCH.at);
    expect(latestFetchedAt(FETCH.at, undefined)).toBe(FETCH.at);
    expect(latestFetchedAt(undefined, undefined)).toBeUndefined();
  });
});

describe('feedFreshness (the button microcopy)', () => {
  // 10:05Z is 13:05 in Kyiv summer.
  const now = new Date('2026-08-04T10:30:00.000Z');

  it('is fresh while the payload carries today’s Kyiv date', () => {
    expect(feedFreshness('2026-08-04T10:05:00.000Z', now)).toEqual({
      state: 'fresh',
      at: '2026-08-04T10:05:00.000Z',
    });
  });

  it('is stale for an older payload', () => {
    expect(feedFreshness(CACHE.at, now)?.state).toBe('stale');
  });

  it('uses the KYIV day boundary, not UTC', () => {
    // 21:30Z is already the next day in Kyiv → still today.
    expect(feedFreshness('2026-08-03T21:30:00.000Z', now)?.state).toBe('fresh');
  });

  it('is absent until a fetch has ever succeeded', () => {
    expect(feedFreshness(undefined, now)).toBeUndefined();
  });
});

describe("answerFreshness (the archive's answer)", () => {
  const now = new Date('2026-08-04T10:30:00.000Z');

  it("takes the latest observation of today's rows", () => {
    expect(
      answerFreshness(['2026-08-03T22:00:00.000Z', '2026-08-04T07:00:00.000Z'], [], now),
    ).toEqual({ state: 'fresh', at: '2026-08-04T07:00:00.000Z' });
  });

  it('is stale at the latest earlier day when no row is of today', () => {
    expect(answerFreshness([], ['2026-08-01', '2026-08-02'], now)).toEqual({
      state: 'stale',
      at: '2026-08-02',
    });
  });

  it('is absent when the archive holds nothing', () => {
    expect(answerFreshness([], [], now)).toBeUndefined();
  });
});

describe('fetchButtonState (the button state machine)', () => {
  const base = { linked: 2, otherDay: false, loading: false, flash: false };

  it('resolves in the pinned precedence', () => {
    expect(fetchButtonState({ ...base, linked: 0, otherDay: true, loading: true })).toBe(
      'unlinked',
    );
    // Gated before in-flight: a date moved off today mid-fetch reads as "nothing to fetch".
    expect(fetchButtonState({ ...base, otherDay: true, loading: true })).toBe('otherDay');
    expect(fetchButtonState({ ...base, loading: true, flash: true })).toBe('loading');
    expect(fetchButtonState({ ...base, flash: true })).toBe('success');
    expect(fetchButtonState(base)).toBe('idle');
  });
});
