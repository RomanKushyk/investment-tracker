// The Daily-quotes fetch ritual; pure decisions live in ./fetch-quotes.ts. A press reads the
// archive's quotes over the user API, never the provider (*External sources*), and writes draft
// text and provenance only: the save press is still the only way in.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import { kyivDateIso } from '@quirenote/core/dates';
import { matchAssets, type InzhurQuote, type ParsedFeed } from '@quirenote/core/inzhur/parse';
import type { Asset, QuoteSource } from '@quirenote/core/types';
import type { QuotesBody } from '@quirenote/core/view/serve';
import { UNPATCHED_TOAST } from '../../app/toast-over-sheet';
import { useArchiveQuotes } from '../../hooks/queries';
import { useDraft } from '../../state/draft';
import {
  answerFreshness,
  fetchButtonState,
  latestFetchedAt,
  linkedCount,
  offerVisible,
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

/** The archive's quotes of today, read as the provider's feed was. */
const feedOf = (answer: QuotesBody): ParsedFeed => ({ entries: answer.entries, skipped: [] });

export interface QuoteOffer {
  value: number;
  /** The offered number is not today's latest: an earlier day's, or the answer held when a press
   *  failed. */
  stale: boolean;
  /** When the offered price was observed — the "as of 25.07" in the stale label. */
  at: string;
}

export interface QuoteFetch {
  state: FetchButtonState;
  /** Header microcopy source; undefined until the archive has answered with a quote. */
  freshness: FeedFreshness | undefined;
  /** Instant to render in the transient "Updated 13:05" label: the press's. */
  flashAt: string | undefined;
  /** The archive's quotes of today in the feed's shape, as the screen last read them. */
  feed: ParsedFeed | undefined;
  /** When the archive observed `feed`'s latest quote — never the press's instant, and never the
   *  date in the picker. Anything reasoning about how old the provider's prices are dates them
   *  from here. */
  feedFetchedAt: string | undefined;
  fetchQuotes: () => void;
  chipFor: (asset: Asset) => ProvenanceChip | undefined;
  /** The number of the last fill that wrote this row, which plays the fill's motion; an
   *  accepted offer is no fill. */
  fillFor: (asset: Asset) => number | undefined;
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
  const { data, read } = useArchiveQuotes(linkedCount(assets) > 0);
  // The press's own: the screen's opening read and a refetch on focus spin no button.
  const [pressing, setPressing] = useState(false);
  const date = useDraft((s) => s.date);
  const quotes = useDraft((s) => s.quotes);
  const origins = useDraft((s) => s.origins);
  // Stamped with the day they were made for, so another date's rows never see them.
  const [offers, setOffers] = useState<{ day: string; byId: Record<string, QuoteOffer> }>({
    day: '',
    byId: {},
  });
  const [flashAt, setFlashAt] = useState<string | undefined>(undefined);
  // Numbered per fill, so a second press that refills the same value plays again.
  const [fill, setFill] = useState<{ n: number; ids: readonly string[] }>({ n: 0, ids: [] });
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
    (answer: QuotesBody, source: QuoteSource) => {
      // A read that lands answers the failure, whose held answer would overwrite its offers.
      if (source === 'fetch') toast.dismiss(FETCH_FAILED_TOAST);
      const draft = useDraft.getState();
      // An answer for another day than the screen's (the two reads straddling midnight) would
      // store that day's price as this one's.
      if (offToday(draft.date, today) || answer.date !== today) return;
      const { linked } = matchAssets(assets, feedOf(answer), unitsHeld);
      // Each row is stamped with when the archive observed it, not with the press.
      const observed = new Map<InzhurQuote, string>(answer.entries.map((e) => [e, e.observedAt]));
      const atOf = new Map(linked.map((m) => [m.asset.id, observed.get(m.quote)!]));
      const {
        fills,
        offers: pending,
        negative: negativeToday,
        noCount: noCountToday,
      } = reconcileFetched(linked, draft.quotes, draft.origins, language);
      for (const fill of fills) {
        draft.fillQuote(fill.assetId, inputValue(fill.value, 2), {
          source,
          at: atOf.get(fill.assetId)!,
        });
      }
      if (fills.length > 0) setFill(({ n }) => ({ n: n + 1, ids: fills.map((x) => x.assetId) }));
      // A ref with no row today fills nothing: its latest earlier sell is offered, dated. As a
      // feed entry with no schedule, it values the position and says nothing about the bond.
      const older = new Map<InzhurQuote, string>(
        answer.earlier.map(({ kind, ref, sellUAH, asOf }) => [
          { kind, ref, sellUAH, paymentSchedule: [] },
          asOf,
        ]),
      );
      const earlier = matchAssets(assets, { entries: [...older.keys()], skipped: [] }, unitsHeld);
      // Wholesale: every resolve re-decides all rows, which un-hides a dismissed offer.
      setOffers({
        day: today,
        byId: Object.fromEntries([
          ...pending.map((offer) => [
            offer.assetId,
            { value: offer.value, stale: source === 'cache', at: atOf.get(offer.assetId)! },
          ]),
          ...earlier.linked.flatMap((m) =>
            m.value === undefined
              ? []
              : [[m.asset.id, { value: m.value, stale: true, at: older.get(m.quote)! }]],
          ),
        ]),
      });
      // THE SUCCESS FLASH BELONGS TO A PRESS THAT SUCCEEDED; applying the held answer after
      // a failure must not claim it.
      if (source === 'fetch') setFlashAt(new Date().toISOString());
      // A row offered an earlier day's quote is valued by the same count, so it is told alike.
      const noValue = (kind: 'negative' | 'no-count') =>
        earlier.linked.filter((m) => m.noValue === kind).map((m) => m.asset.id);
      const negative = [...negativeToday, ...noValue('negative')];
      const noCount = [...noCountToday, ...noValue('no-count')];
      const valued = [...linked, ...earlier.linked];
      // NAMED, NOT COUNTED: a count leaves the owner to find which, when this knows.
      const nameOf = (id: string) => assets.find((a) => a.id === id)?.name ?? id;
      // SAID OUT LOUD, because the row is FILLED from the link's old total and nothing
      // on screen looks wrong. GATED ON A LIVE FETCH — ONE RULE SERVES ALL THREE
      // TOASTS: this claims a row WAS valued, so on the cache path it would compete
      // with the cache's own account of that value, while the two below are claims
      // about the LEDGER and are ungated. Minus the rows not valued at all, for which
      // it is simply false; a first-time link can be in both sets.
      const stale = incompleteLedgers.filter(
        (id) => valued.some((m) => m.asset.id === id) && !noCount.includes(id),
      );
      if (source === 'fetch' && stale.length > 0) {
        toast.info(t.dailyQuotes.staleLedgerRows(stale.map(nameOf).join(', ')), {
          id: 'stale-ledger',
          ...UNPATCHED_TOAST,
        });
      }
      // A HOLDING CANNOT BE NEGATIVE. `error`, not `info`: the one above describes
      // a value that is merely old, this an impossible ledger. The prices it was
      // noticed alongside are irrelevant, and the cache path is the one the owner
      // takes for days while the network is down.
      if (negative.length > 0) {
        toast.error(t.dailyQuotes.negativeUnits(negative.map(nameOf).join(', ')), {
          id: 'negative-units',
          ...UNPATCHED_TOAST,
        });
      }

      // NO COUNT AT ALL, the one state nothing else on the screen explains: the row is
      // linked, the feed HAS it, and the fetch still leaves it empty. It takes
      // precedence over the stale toast, which claims the row WAS valued. `info`,
      // not `error` — nothing is wrong, the app is saying what it needs.
      if (noCount.length > 0) {
        toast.info(t.dailyQuotes.noUnitsRecorded(noCount.map(nameOf).join(', ')), {
          id: 'no-units-recorded',
          ...UNPATCHED_TOAST,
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

  // EVERY PRESS SENDS A REQUEST, with the validator held: a check rewrites a row in place during
  // the day, and an unchanged answer is a 304 that costs no body.
  const fetchQuotes = useCallback(() => {
    void (async () => {
      // No roundtrip for a day that cannot use it; `apply` refuses on its own as well.
      if (offToday(useDraft.getState().date, today)) return;
      // What the screen holds before the press: a failure's offer, never applied by itself.
      const held = data;
      setPressing(true);
      const answer = await read();
      // The screen went while the read was out: nothing is left to fill or tell.
      const current = live.current;
      if (current === null) return;
      setPressing(false);
      if (answer !== undefined) {
        current(answer, 'fetch');
        return;
      }
      // A failure on a day the date has since left offers an answer that day would refuse.
      if (offToday(useDraft.getState().date, today)) return;
      // Labelled by when its values were observed, which for an earlier day's is not its date.
      const heldAt =
        held === undefined
          ? undefined
          : (latestFetchedAt(...held.entries.map((e) => e.observedAt)) ??
            latestFetchedAt(...held.earlier.map((e) => e.asOf)) ??
            held.date);
      // Never silent, never a thrown boundary: the held answer is offered, never applied, and
      // lands under the stale chip (RFC 5861 §4).
      toast.error(t.dailyQuotes.fetchFailed, {
        id: FETCH_FAILED_TOAST,
        ...UNPATCHED_TOAST,
        ...(held === undefined || heldAt === undefined
          ? {}
          : {
              // The offer must not vanish unread: it stays until used or closed (A3).
              duration: Infinity,
              closeButton: true,
              action: {
                label: t.dailyQuotes.useValuesFrom(f.dateShort(kyivDateIso(new Date(heldAt)))),
                onClick: () => live.current?.(held, 'cache'),
              },
            }),
      });
    })();
  }, [data, read, f, t, today]);

  const chipFor = useCallback(
    (asset: Asset) =>
      provenanceChip(asset.inzhur !== undefined, {
        raw: quotes[asset.id],
        origin: origins[asset.id],
      }),
    [origins, quotes],
  );

  const fillFor = useCallback(
    (asset: Asset) => (fill.ids.includes(asset.id) ? fill.n : undefined),
    [fill],
  );

  const offerFor = useCallback(
    (asset: Asset) => {
      const offer = offersHere ? offers.byId[asset.id] : undefined;
      if (offer === undefined) return undefined;
      const row = { raw: quotes[asset.id], origin: origins[asset.id] };
      return offerVisible(row, offer.value, language, offer.stale) ? offer : undefined;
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

  const feed = useMemo(() => (data === undefined ? undefined : feedOf(data)), [data]);
  const observed = data?.entries.map((e) => e.observedAt) ?? [];

  return {
    state: fetchButtonState({
      linked: linkedCount(assets),
      otherDay: offToday(date, today),
      loading: pressing,
      flash: flashAt !== undefined,
    }),
    freshness: answerFreshness(observed, data?.earlier.map((e) => e.asOf) ?? [], new Date()),
    flashAt,
    feed,
    feedFetchedAt: latestFetchedAt(...observed),
    fetchQuotes,
    chipFor,
    fillFor,
    offerFor,
    acceptOffer,
    dismissOffer,
  };
}
