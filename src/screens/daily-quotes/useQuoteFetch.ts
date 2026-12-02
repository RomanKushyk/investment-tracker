// The Daily-quotes fetch ritual; pure decisions live in ./fetch-quotes.ts. NOTHING
// HERE TOUCHES THE REPOSITORY — a fetch writes draft text and provenance, and the
// save press is still the only way in.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { kyivDateIso } from '@quirenote/core/dates';
import { INZHUR_REFRESH_HOUR, matchAssets, type ParsedFeed } from '@quirenote/core/inzhur/parse';
import type { Asset, QuoteSource } from '@quirenote/core/types';
import { useInzhurAssets, type InzhurFeed } from '../../hooks/useInzhurAssets';
import { useDraft } from '../../state/draft';
import {
  feedFreshness,
  fetchButtonState,
  latestFetchedAt,
  linkedCount,
  offerVisible,
  payloadStillFresh,
  provenanceChip,
  reconcileFetched,
  type FeedFreshness,
  type FetchButtonState,
  type ProvenanceChip,
} from './fetch-quotes';
import { inputValue } from '@quirenote/core/money';
import { useFormat } from '../../hooks/useFormat';
import { useT } from '../../i18n/useT';
import { useSettings } from '../../state/settings';

/** The success flash reverts to the idle label after this long. */
const FLASH_MS = 2500;

/** An empty draft date stands in for today (`selectedDate = date || today` on the screen). */
const offToday = (date: string, today: string) => date !== '' && date !== today;

const FETCH_FAILED_TOAST = 'fetch-failed';

export interface QuoteOffer {
  value: number;
  /** The offered number came from the last-good cache, not a live fetch. */
  stale: boolean;
  /** Fetch instant behind the offer — the "as of 25.07" in the stale label. */
  at: string;
}

export interface QuoteFetch {
  state: FetchButtonState;
  /** Header microcopy source; undefined until a fetch has ever succeeded. */
  freshness: FeedFreshness | undefined;
  /** Instant to render in the transient "Updated 13:05" label. */
  flashAt: string | undefined;
  /** Whatever feed is in hand, live or the last-good cache. */
  feed: ParsedFeed | undefined;
  /** The instant `feed` was actually fetched — NOT "now" on a cache hit, and never the
   *  date in the picker. Anything reasoning about how old the provider's prices are
   *  dates them from here, or it blames the provider for the cache's own age. */
  feedFetchedAt: string | undefined;
  fetchQuotes: () => void;
  chipFor: (asset: Asset) => ProvenanceChip | undefined;
  offerFor: (asset: Asset) => QuoteOffer | undefined;
  acceptOffer: (assetId: string) => void;
  dismissOffer: (assetId: string) => void;
}

export function useQuoteFetch(
  assets: Asset[],
  /** An asset absent from this record is valued from its stored link total instead. */
  unitsHeld: Record<string, number>,
  /** Assets whose ledger holds position-moving rows but cannot be counted. They fall
   *  back to the link's hand-typed total, so the fetch reports a number that is old
   *  and, after a sale, too large — the only way that becomes visible. */
  incompleteLedgers: readonly string[],
  /** The screen's day. The feed is struck for it, so on any other day nothing from it is filled
   *  or offered: that day would store today's price as its own. */
  today: string,
): QuoteFetch {
  const t = useT();
  const f = useFormat();
  const language = useSettings((s) => s.language);
  const { data, lastGood, isFetching, fetchAssets } = useInzhurAssets();
  const date = useDraft((s) => s.date);
  const quotes = useDraft((s) => s.quotes);
  const origins = useDraft((s) => s.origins);
  // Stamped with the day they were made for, so another date's rows never see them.
  const [offers, setOffers] = useState<{ day: string; byId: Record<string, QuoteOffer> }>({
    day: '',
    byId: {},
  });
  const [flashAt, setFlashAt] = useState<string | undefined>(undefined);
  const offersHere = offers.day === today && !offToday(date, today);

  useEffect(() => {
    if (flashAt === undefined) return;
    const timer = setTimeout(() => setFlashAt(undefined), FLASH_MS);
    return () => clearTimeout(timer);
  }, [flashAt]);

  // The failure toast's cache action would be refused on another day, so it goes with the day.
  useEffect(() => {
    if (offToday(date, today)) toast.dismiss(FETCH_FAILED_TOAST);
  }, [date, today]);

  // The toast stays until used, but its offer is this screen's: it goes with the screen, and with
  // the session the screen leaves for. Its action does nothing once the screen has gone (`live`).
  useEffect(() => () => void toast.dismiss(FETCH_FAILED_TOAST), []);

  // Reads the draft through getState(), so a second press reconciles against the screen, and a
  // date moved off today since the press or the failure toast is refused.
  const apply = useCallback(
    (feed: InzhurFeed, source: QuoteSource) => {
      // A fetch that lands answers the failure, whose cache would overwrite its offers.
      if (source === 'fetch') toast.dismiss(FETCH_FAILED_TOAST);
      const draft = useDraft.getState();
      if (offToday(draft.date, today)) return;
      const { linked } = matchAssets(assets, feed.feed, unitsHeld);
      const {
        fills,
        offers: pending,
        negative,
        noCount,
      } = reconcileFetched(linked, draft.quotes, draft.origins, language);
      for (const fill of fills) {
        draft.fillQuote(fill.assetId, inputValue(fill.value, 2), { source, at: feed.fetchedAt });
      }
      // Wholesale: every resolve re-decides all rows, which un-hides a dismissed offer.
      setOffers({
        day: today,
        byId: Object.fromEntries(
          pending.map((offer) => [
            offer.assetId,
            { value: offer.value, stale: source === 'cache', at: feed.fetchedAt },
          ]),
        ),
      });
      // THE SUCCESS FLASH BELONGS TO A FETCH THAT SUCCEEDED; applying the CACHE after
      // a failure must not claim it.
      if (source === 'fetch') setFlashAt(feed.fetchedAt);
      // NAMED, NOT COUNTED: a count leaves the owner to find which, when this knows.
      const nameOf = (id: string) => assets.find((a) => a.id === id)?.name ?? id;
      // SAID OUT LOUD, because the row is FILLED from the link's old total and nothing
      // on screen looks wrong. GATED ON A LIVE FETCH — ONE RULE SERVES ALL THREE
      // TOASTS: this claims a row WAS valued, so on the cache path it would compete
      // with the cache's own account of that value, while the two below are claims
      // about the LEDGER and are ungated. Minus the rows not valued at all, for which
      // it is simply false; a first-time link can be in both sets.
      const stale = incompleteLedgers.filter(
        (id) => linked.some((m) => m.asset.id === id) && !noCount.includes(id),
      );
      if (source === 'fetch' && stale.length > 0) {
        toast.info(t.dailyQuotes.staleLedgerRows(stale.map(nameOf).join(', ')), {
          id: 'stale-ledger',
        });
      }
      // A HOLDING CANNOT BE NEGATIVE. `error`, not `info`: the one above describes
      // a value that is merely old, this an impossible ledger. The prices it was
      // noticed alongside are irrelevant, and the cache path is the one the owner
      // takes for days while the network is down.
      if (negative.length > 0) {
        toast.error(t.dailyQuotes.negativeUnits(negative.map(nameOf).join(', ')), {
          id: 'negative-units',
        });
      }

      // NO COUNT AT ALL, the one state nothing else on the screen explains: the row is
      // linked, the feed HAS it, and the fetch still leaves it empty. It takes
      // precedence over the stale toast, which claims the row WAS valued. `info`,
      // not `error` — nothing is wrong, the app is saying what it needs.
      if (noCount.length > 0) {
        toast.info(t.dailyQuotes.noUnitsRecorded(noCount.map(nameOf).join(', ')), {
          id: 'no-units-recorded',
        });
      }
    },
    [assets, unitsHeld, incompleteLedgers, language, t, today],
  );

  // The screen as it renders now, or null once it has gone: a fetch or a toast that outlives the
  // render that started it acts on the current ledger, or not at all.
  const live = useRef<typeof apply | null>(null);
  useLayoutEffect(() => {
    live.current = apply;
    return () => {
      live.current = null;
    };
  }, [apply]);

  const fetchQuotes = useCallback(() => {
    void (async () => {
      // No roundtrip for a day that cannot use it; `apply` refuses on its own as well.
      if (offToday(useDraft.getState().date, today)) return;
      // Still fresh on the same feed day: re-serve it, no second roundtrip.
      if (
        data !== undefined &&
        payloadStillFresh(data.fetchedAt, new Date(), INZHUR_REFRESH_HOUR)
      ) {
        apply(data, 'fetch');
        return;
      }
      const feed = await fetchAssets();
      // The screen went while the feed was out, which cancels it: nothing is left to fill or tell.
      const current = live.current;
      if (current === null) return;
      if (feed !== undefined) {
        current(feed, 'fetch');
        return;
      }
      // A failure on a day the date has since left offers a cache that day would refuse.
      if (offToday(useDraft.getState().date, today)) return;
      // Never silent, never a thrown boundary: the cache is offered, never applied.
      toast.error(t.dailyQuotes.fetchFailed, {
        id: FETCH_FAILED_TOAST,
        ...(lastGood === undefined
          ? {}
          : {
              // The offer must not vanish unread: it stays until used or closed (A3).
              duration: Infinity,
              closeButton: true,
              action: {
                label: t.dailyQuotes.useValuesFrom(
                  f.dateShort(kyivDateIso(new Date(lastGood.fetchedAt))),
                ),
                onClick: () => live.current?.(lastGood, 'cache'),
              },
            }),
      });
    })();
  }, [apply, data, fetchAssets, lastGood, f, t, today]);

  const chipFor = useCallback(
    (asset: Asset) =>
      provenanceChip(asset.inzhur !== undefined, {
        raw: quotes[asset.id],
        origin: origins[asset.id],
      }),
    [origins, quotes],
  );

  const offerFor = useCallback(
    (asset: Asset) => {
      const offer = offersHere ? offers.byId[asset.id] : undefined;
      if (offer === undefined) return undefined;
      const row = { raw: quotes[asset.id], origin: origins[asset.id] };
      return offerVisible(row, offer.value, language) ? offer : undefined;
    },
    [language, offers, offersHere, origins, quotes],
  );

  const dismissOffer = useCallback((assetId: string) => {
    setOffers((current) => {
      const byId = { ...current.byId };
      delete byId[assetId];
      return { ...current, byId };
    });
  }, []);

  const acceptOffer = useCallback(
    (assetId: string) => {
      const offer = offersHere ? offers.byId[assetId] : undefined;
      if (offer === undefined) return;
      useDraft.getState().fillQuote(assetId, inputValue(offer.value, 2), {
        source: offer.stale ? 'cache' : 'fetch',
        at: offer.at,
      });
      dismissOffer(assetId);
    },
    [dismissOffer, offers, offersHere],
  );

  return {
    state: fetchButtonState({
      linked: linkedCount(assets),
      otherDay: offToday(date, today),
      loading: isFetching,
      flash: flashAt !== undefined,
    }),
    freshness: feedFreshness(latestFetchedAt(data?.fetchedAt, lastGood?.fetchedAt), new Date()),
    flashAt,
    feed: data?.feed ?? lastGood?.feed,
    feedFetchedAt: data?.fetchedAt ?? lastGood?.fetchedAt,
    fetchQuotes,
    chipFor,
    offerFor,
    acceptOffer,
    dismissOffer,
  };
}
