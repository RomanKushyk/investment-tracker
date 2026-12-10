import { useEffect, useMemo, useRef, useState } from 'react';
import { ListChecks } from 'lucide-react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';

import { ScreenLegalLine } from '../app/LegalLine';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { DatePicker } from '../components/ui/DatePicker';
import { ParseSkips } from '../components/ui/ParseSkips';
import { ReminderStrip } from '../components/ui/ReminderStrip';
import { HeldBox } from '../app/ScreenEntry';
import { useHold } from '../hooks/loading';
import {
  dayQuery,
  toastWriteFailure,
  useDayQuotes,
  useSaveSnapshot,
  useView,
  useViewReady,
} from '../hooks/queries';
import { selectQuotesForm } from '../hooks/slices';
import { couponReminderId, dueCoupons } from '@quirenote/core/accrual';
import { dayBefore, kyivDateIso } from '@quirenote/core/dates';
import { investedByAsset, ledgerUnits, unitsByAsset } from '@quirenote/core/derive';
import type { QuoteVerdict } from '@quirenote/core/inzhur/dcf';
import { useDraft } from '../state/draft';
import { useSettings } from '../state/settings';
import { CouponDueCard } from './daily-quotes/CouponDueCard';
import { FetchQuotesButton } from './daily-quotes/FetchQuotesButton';
import { collectQuotes, quoteProgress, yesterdayQuote } from './daily-quotes/quotes';
import {
  accrualSuggestion,
  bondQuoteCheck,
  couponPrefill,
  feedSchedule,
} from './daily-quotes/suggestions';
import { useQuoteFetch } from './daily-quotes/useQuoteFetch';
import { QuoteRow } from './daily-quotes/QuoteRow';
import { PendingChange } from './daily-quotes/PendingChange';
import { YieldTeaser } from './daily-quotes/YieldTeaser';
import { QuoteRowsPlaceholder } from './placeholders';
import { inputValue } from '@quirenote/core/money';
import { useFormat } from '../hooks/useFormat';
import { useHeldList } from '../hooks/useHeldList';
import { useIsDesktop } from '../hooks/useIsDesktop';
import { useKeyboardOpen } from '../app/keyboard-inset';
import { useEnterOnArrival } from '../app/screen-entry';
import { useT } from '../i18n/useT';

/**
 * Publishes the action bar's RENDERED height as `--action-bar-h` while the bar
 * is up, and removes the property when it goes. Returns the ref to hang on it.
 *
 * sonner is mounted above the router and takes one static `mobileOffset`
 * string, so it cannot be told about a bar that comes and goes on one route; a
 * custom property is the only channel between them, and the arithmetic happens
 * in `AppToaster.tsx`'s `max()`.
 *
 * MEASURED, NOT MIRRORED: the spacer below already writes that sum out, and a
 * third copy is a third thing to forget. `ResizeObserver` rather than a one-shot
 * measure, because the safe-area inset changes on rotation.
 */
function useActionBarHeight(active: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    const root = document.documentElement;
    if (!active || !el) return;
    const write = () => root.style.setProperty('--action-bar-h', `${el.offsetHeight}px`);
    write();
    const observer = new ResizeObserver(write);
    observer.observe(el);
    return () => {
      observer.disconnect();
      // Removed, not zeroed: the toast's `max()` falls back on its own, and a stale
      // `--action-bar-h` would push every toast up by the height of a bar that is gone.
      root.style.removeProperty('--action-bar-h');
    };
  }, [active]);
  return ref;
}

export function DailyQuotes() {
  const f = useFormat();
  const t = useT();
  // One slice of the view, whose rows keep a stable identity from read to read: the memos below
  // key on them. The yield card is a figure, cut to today; the form and the cards read every row.
  const { assets, transactions, day: opening, yields } = useView(selectQuotesForm);
  const { date, quotes, setDate, setQuote, fillQuote, setBaseline } = useDraft();
  const saveSnapshot = useSaveSnapshot();
  // The view's day, so the due cards change day in the render the yield card does; a clock
  // read inside a memo below would be a value its deps cannot see.
  const today = opening.date;
  const selectedDate = date || today;
  // What was recorded on the picked day and before it. The caller's day rides the view; another is
  // read, and is an empty day until it lands, with its rows held once that has taken a while.
  const { day, pending: dayPending } = useDayQuotes(selectedDate, opening);
  const dayHeld = useHold(dayPending, [dayQuery(selectedDate).queryKey]);
  const dayRows = useEnterOnArrival(dayPending || dayHeld);
  // The units the ledger says are held ON THE DRAFTED DATE, not today's: a quote
  // drafted for a past day must value the position that existed then, or a
  // purchase landing restates history. `matchAssets` falls back to the asset's
  // stored total for any asset this does not answer for, and `incomplete` is what
  // makes a half-counted ledger visible instead of silently taking that total.
  const ledger = useMemo(
    () => ledgerUnits(transactions, selectedDate),
    [transactions, selectedDate],
  );
  // The fetch ritual only ever writes the draft store — "Save snapshot" stays the sole write path.
  const fetch = useQuoteFetch(assets, ledger.units, ledger.incomplete, today);
  // Pure local derivations, so nothing here waits on a fetch.
  const { autoQuoteSuggest, couponSuggest, dismissedReminders, dismissReminder, language } =
    useSettings();
  // Ghosts dismissed this session, stamped with the date dismissed: a dismissal is
  // a "not today", so another date's draft suggests again. Keying the state by date
  // beats resetting it from an effect.
  const [dismissed, setDismissed] = useState<{ date: string; ids: string[] }>({
    date: '',
    ids: [],
  });

  // Pinned from the view's day, never from the empty view's, which is the device's clock.
  const ready = useViewReady();
  useEffect(() => {
    if (ready && !date) setDate(today);
  }, [ready, date, setDate, today]);

  const dismissedSuggestions = dismissed.date === selectedDate ? dismissed.ids : [];
  const recorded = day.quotes;

  // Prefill any asset the user has not touched this session, from the day's recorded quotes merged with the draft.
  useEffect(() => {
    for (const assetId of Object.keys(recorded)) {
      if (!(assetId in quotes)) setQuote(assetId, inputValue(recorded[assetId], 2));
    }
  }, [recorded, quotes, setQuote]);

  const collected = collectQuotes(quotes, assets, language);
  const filledCount = Object.keys(collected.quotes).length;
  const progress = quoteProgress(assets, ledger.units, selectedDate, collected.quotes);

  // What the draft's day records, kept with the draft once read: an ended session compares the
  // draft against it on any route.
  useEffect(() => {
    if (ready && !dayPending) setBaseline({ recorded, ids: assets.map((a) => a.id) });
  }, [ready, dayPending, recorded, assets, setBaseline]);

  function handleSave() {
    // Refuse before writing: a row that cannot be read must not vanish from the day
    // silently, and the save clears a quote the day holds that the drafts left out.
    if (collected.unreadable.length > 0) {
      const names = collected.unreadable
        .map((id) => assets.find((a) => a.id === id)?.name ?? id)
        .join(', ');
      toast.error(t.dailyQuotes.unreadableToast(names));
      return;
    }
    if (filledCount === 0) {
      toast.error(t.dailyQuotes.nothingToSave);
      return;
    }
    saveSnapshot.mutate(
      { date: selectedDate, quotes: collected.quotes, stored: day.quotes },
      {
        onSuccess: () => toast.success(t.dailyQuotes.snapshotSavedToast),
        onError: (error) => toastWriteFailure(error, t.dailyQuotes.saveFailed),
      },
    );
  }

  function handleCopyYesterday() {
    for (const a of assets) {
      const y = yesterdayQuote(day.previous, a.id);
      if (y !== undefined) setQuote(a.id, inputValue(y, 2));
    }
  }

  // Computed once per feed rather than per render: each check runs a discounted
  // cash-flow pass (many more when it bisects), and this component re-renders on
  // every keystroke in every quote input.
  const feedDate =
    fetch.feedFetchedAt === undefined ? undefined : kyivDateIso(new Date(fetch.feedFetchedAt));
  const verdicts = useMemo(() => {
    const out: Record<string, QuoteVerdict | undefined> = {};
    for (const a of assets) out[a.id] = bondQuoteCheck(a, fetch.feed, feedDate);
    return out;
  }, [assets, fetch.feed, feedDate]);

  // A KEYBOARD BAR, not scroll-into-view, and the choice is forced by where the controls
  // sit: both are BELOW all four quote rows, so no amount of scrolling the focused row brings
  // them out from under the keyboard. With the keyboard closed they sit inline under the list
  // and the dock stays (open-values-shell-controls.md § Signed, item 4). It carries the same
  // two controls, so they are rendered here or in flow, never both.
  const desktop = useIsDesktop();
  const keyboard = useKeyboardOpen();
  const stickyActions = !desktop && keyboard;
  const actionBarRef = useActionBarHeight(stickyActions);

  // The latest save of any day, which every day's read answers alike: the stamp is the dataset's.
  const lastSavedAt = opening.savedAt ?? undefined;
  const invested = investedByAsset(transactions);

  // A suggestion, never a draft. Accepting it is the only path into the draft
  // store, and it lands as a MACHINE fill, so a later fetch may still replace it.
  function suggestionFor(assetId: string): number | undefined {
    if (!autoQuoteSuggest || dismissedSuggestions.includes(assetId)) return undefined;
    const asset = assets.find((a) => a.id === assetId);
    if (asset === undefined) return undefined;
    const value = accrualSuggestion(
      asset,
      day.previous,
      invested[assetId] ?? 0,
      selectedDate,
      fetch.feed,
      // Units as of the DRAFTED date, which is the count the accrual and the gap's coupons scale by.
      ledger.units[assetId],
      transactions,
    );
    return value === null ? undefined : value;
  }

  // The skipped occurrences go INTO the derivation rather than filtering its
  // result: a skipped coupon must step aside for the next one on the grid, not
  // silence the asset.
  const due = useMemo(
    () =>
      couponSuggest
        ? dueCoupons(assets, transactions, today, { dismissed: dismissedReminders })
        : [],
    [couponSuggest, assets, transactions, today, dismissedReminders],
  );

  // A card that leaves is held for its fold, as long as its fold (`due` is a memo, so its identity
  // holds between renders that change nothing).
  const held = useHeldList(due, (d) => couponReminderId(d.assetId, d.date), 300);

  // One entry per DUE DATE, not per card: several coupons can fall on one day.
  // THE DAY BEFORE, NOT THE COUPON'S OWN DAY, because the two consumers of a
  // units count want different bounds. Valuing a position wants the END of the
  // date asked about; a coupon is paid on the holding the day OPENED with — a
  // bond's final coupon falls on its maturity date, the same date as the
  // redemption that closes it, so an inclusive bound summed the payout and the
  // disposal together and got zero. It cuts the other way too, and correctly:
  // units bought ON the payment date do not earn that payment.
  const unitsOnCouponDate = useMemo(() => {
    const out: Record<string, Record<string, number>> = {};
    for (const { item: d } of held) out[d.date] ??= unitsByAsset(transactions, dayBefore(d.date));
    return out;
  }, [held, transactions]);
  const rail = assets.length > 0;

  return (
    <>
      {/* COMPOSED LIKE `/payouts` rather than on a centred measure: a screen that reads as a
          different product is a worse outcome than a wide row. The side blocks are permanent, the
          title block is out of the column, the yield teaser is a card, but the measure is `/payouts`'. */}
      <div>
        {/* Above the header row, full composition width; quote-missing is suppressed
            here because the progress pill already says it. */}
        <ReminderStrip place="daily-quotes" />
        {/* IDENTITY AND PROGRESS ONLY. The date is the context every figure below is relative
            to, so it is a control of its own, not decoration beside the title; the pill is a
            fact about the title's own subject. */}
        <div className="mb-1 flex flex-wrap items-center gap-3">
          <h1 tabIndex={-1} className="text-title focus-ring-none">
            {t.screen.dailyQuotes.title}
          </h1>
          {progress && (
            <span
              key={progress.filled}
              className="inline-flex animate-in items-center gap-[5px] text-label font-semibold text-ink duration-150 zoom-in-95"
            >
              <ListChecks size={14} strokeWidth={2.25} aria-hidden className="shrink-0 text-info" />
              {t.dailyQuotes.filled(progress.filled, progress.total)}
            </span>
          )}
        </div>
        <p className="mb-[18px] text-body text-muted">{t.screen.dailyQuotes.subtitle}</p>

        {/* `/payouts`' OWN EXPRESSION, character for character. "Like the other pages"
            IS the requirement here, so a second idiom that merely looked similar would
            be the defect rather than the fix. `min-w-0` on both children is the one
            thing added: an `fr` track floors at its content, and these rows carry an
            input with a width of its own. */}
        <div className="grid grid-cols-[1.6fr_1fr] items-start gap-3.5 max-lg:grid-cols-1">
          <div className="min-w-0">
            {/* THE DAY'S INPUTS WEAR NOTHING, and that is the screen's own rule rather than
                a preference: records are cards, controls are bare. Two dressings were
                refused on the owner's call — a `Card`, which was byte-for-byte the quote
                row's own surface and so read as a row someone had emptied, and the app's
                panel, which read as one surface too many on a screen with cards on both
                sides.
                NO HORIZONTAL PADDING is what makes it look deliberate: the controls line up
                with the card of rows' own edge instead of sitting inside a box. */}
            <div className="mb-3.5">
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <FetchQuotesButton
                    state={fetch.state}
                    freshness={fetch.freshness}
                    flashAt={fetch.flashAt}
                    onFetch={fetch.fetchQuotes}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label htmlFor="daily-quotes-date" className="text-body whitespace-nowrap">
                    {t.dailyQuotes.dateLabel}
                  </label>
                  <DatePicker id="daily-quotes-date" value={selectedDate} onChange={setDate} />
                </div>
              </div>
              <ParseSkips className="mt-2" />
            </div>

            {dayPending || dayHeld ? (
              // The same box is laid out unseen until the delay has passed, so nothing moves.
              <HeldBox drawn={dayHeld}>
                <QuoteRowsPlaceholder />
              </HeldBox>
            ) : (
              assets.length > 0 && (
                <Card ref={dayRows} radius={24} className="flex flex-col p-2">
                  {assets.map((a, i) => (
                    <QuoteRow
                      key={a.id}
                      asset={a}
                      index={i}
                      raw={quotes[a.id]}
                      yesterday={yesterdayQuote(day.previous, a.id)}
                      chip={fetch.chipFor(a)}
                      fill={fetch.fillFor(a)}
                      offer={fetch.offerFor(a)}
                      verdict={verdicts[a.id]}
                      suggestion={suggestionFor(a.id)}
                      onChange={(v) => setQuote(a.id, v)}
                      onAcceptOffer={() => fetch.acceptOffer(a.id)}
                      onDismissOffer={() => fetch.dismissOffer(a.id)}
                      onAcceptSuggestion={() => {
                        const value = suggestionFor(a.id);
                        if (value === undefined) return;
                        fillQuote(a.id, inputValue(value, 2), {
                          source: 'accrual',
                          at: new Date().toISOString(),
                        });
                      }}
                      onDismissSuggestion={() =>
                        setDismissed({
                          date: selectedDate,
                          ids: dismissedSuggestions.includes(a.id)
                            ? dismissedSuggestions
                            : [...dismissedSuggestions, a.id],
                        })
                      }
                    />
                  ))}
                </Card>
              )
            )}

            <div className="mt-[18px] flex flex-wrap items-center gap-2.5">
              {!stickyActions && (
                <>
                  <Button
                    variant="primary"
                    disabled={saveSnapshot.isPending || dayPending}
                    disabledTone="busy"
                    onClick={handleSave}
                  >
                    {t.dailyQuotes.saveSnapshot}
                  </Button>
                  <Button variant="outline" onClick={handleCopyYesterday}>
                    {t.dailyQuotes.copyYesterday}
                  </Button>
                </>
              )}
              {/* ONE COLUMN ONLY. Where the side blocks sit beside the rows this line lives
                  at their foot; where the grid has collapsed it comes back here, because this
                  row must never be left holding only its top margin — and while the keyboard is
                  open its bar has taken the two buttons. CSS cannot move a node between two
                  parents, so it is rendered in both places and each copy hidden where it does
                  not belong; `hidden` is display:none, so no reader meets it twice. */}
              <span className={`ml-auto text-small text-muted ${rail ? 'lg:hidden' : ''}`}>
                {lastSavedAt
                  ? t.dailyQuotes.lastSaved(f.savedAt(lastSavedAt))
                  : t.dailyQuotes.notSavedYet}
              </span>
            </div>
          </div>

          {/* WHAT THE DAY AMOUNTS TO stays below the rows when the grid collapses: an outcome
              read before the work is noise. The coupon card goes above the rest, so order holds.
              With no assets at all there is no rail, and the last-saved line stays in the action row. */}
          {rail && (
            <aside className="flex min-w-0 flex-col gap-3.5">
              {held.map(({ key, item: d, leaving }) => {
                const asset = assets.find((a) => a.id === d.assetId);
                if (asset === undefined) return null;
                return (
                  // The fold carries the aside's gap as a negative bottom margin, so the blocks
                  // below slide up and do not jump when the node goes. `inert` because the hold
                  // would otherwise leave a skipped card's Confirm live for its length.
                  <div
                    key={key}
                    inert={leaving || undefined}
                    className={`grid grid-cols-[minmax(0,1fr)] transition-[grid-template-rows,margin] duration-300 ease-soft ${
                      leaving ? '-mb-3.5 grid-rows-[0fr]' : 'grid-rows-[1fr]'
                    }`}
                  >
                    <div className={`min-h-0 ${leaving ? 'overflow-hidden' : ''}`}>
                      <div
                        className={
                          leaving
                            ? 'animate-out duration-300 fill-mode-forwards fade-out'
                            : undefined
                        }
                      >
                        <CouponDueCard
                          asset={asset}
                          due={d}
                          // As of the COUPON's date, not the drafted quote's: the two differ whenever
                          // a due coupon is confirmed from a day other than its own, and it is the
                          // holding on the payment date that determines what was paid. MEMOISED per
                          // date, because this sits in a render-time map on a screen that re-renders
                          // on every keystroke.
                          prefill={couponPrefill(asset, d, fetch.feed, unitsOnCouponDate[d.date])}
                          schedule={feedSchedule(asset, fetch.feed)}
                          onSkip={() => dismissReminder(couponReminderId(d.assetId, d.date))}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
              <PendingChange
                assets={assets}
                units={ledger.units}
                drafts={quotes}
                previous={day.previous}
                selectedDate={selectedDate}
              />
              <YieldTeaser rows={yields} />
              {/* The side column's copy of the same line — see the action row. `px-1` lines it
                up with the card text above it rather than with the card's edge. */}
              <span className="hidden px-1 text-small text-muted lg:block">
                {lastSavedAt
                  ? t.dailyQuotes.lastSaved(f.savedAt(lastSavedAt))
                  : t.dailyQuotes.notSavedYet}
              </span>
            </aside>
          )}
        </div>
        <ScreenLegalLine />
      </div>

      {stickyActions && (
        <>
          {/* The page has to give up the bar's height, or the last card sits under it at
              the bottom of the scroll range — the exact obstruction the scroll surface
              exists to prevent. MIRRORS THE BAR'S OWN EXPRESSION rather than a literal: a
              flat number was right at a zero inset and short on a home-indicator device,
              exactly where the obstruction would come back. */}
          <div aria-hidden className="h-[calc(61px+max(8px,env(safe-area-inset-bottom)))]" />
          {/* PORTALLED TO THE BODY: `position: fixed` resolves against the nearest ancestor
              with a transform, which a block holds while it enters (`screen-entry.ts`). */}
          {createPortal(
            <div
              ref={actionBarRef}
              // A press keeps the field's focus, as a keyboard accessory does: focus on the button
              // would read as the keyboard closing and unmount the bar before the click lands. The
              // compat mousedown too, which some WebKit builds send after a cancelled pointerdown.
              onPointerDown={(e) => e.preventDefault()}
              onMouseDown={(e) => e.preventDefault()}
              // The bar rides the VISUAL viewport, not the layout one: on iOS the keyboard
              // does not shrink the layout viewport, so `bottom: 0` would put these two
              // buttons underneath it. `bottom` rather than a transform, because a transform
              // would make its own children's `position: fixed` resolve against it.
              //
              // Read from the root's `--keyboard-inset` rather than subscribed to here: a
              // subscription in this bar would re-render the whole route on every
              // visual-viewport event to move one fixed box, and CSS moves every surface that
              // needs the number without React hearing about it.
              className="fixed inset-x-0 bottom-[var(--keyboard-inset,0px)] z-30 flex animate-in gap-2 glass px-3 pt-2 pb-[max(8px,env(safe-area-inset-bottom))] duration-220 slide-in-from-bottom-2"
            >
              {/* SQUARE CORNERS, in the 360 bar's glass (controls-and-overlays.md § Settled by the
                  brief): a full-bleed bar has no designed short side, so the proportional rule
                  has nothing to read. */}
              <Button
                variant="primary"
                className="flex-1"
                disabled={saveSnapshot.isPending || dayPending}
                disabledTone="busy"
                onClick={handleSave}
              >
                {t.dailyQuotes.saveSnapshot}
              </Button>
              <Button variant="outline" className="flex-1" onClick={handleCopyYesterday}>
                {t.dailyQuotes.copyYesterday}
              </Button>
            </div>,
            document.body,
          )}
        </>
      )}
    </>
  );
}
