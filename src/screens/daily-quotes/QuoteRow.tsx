import { Clock, Pencil, RefreshCw, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { EASE_SOFT } from '../../app/screen-entry';
import { AssetAvatar } from '../../components/ui/AssetAvatar';
import { fieldVariants } from '../../components/ui/field-variants';
import { NumberField } from '../../components/ui/NumberField';
import { Reveal } from '../../components/ui/Reveal';
import { TAP_44, TAP_44_BOX } from '../../components/ui/tap-target';
import { kyivDateIso, kyivTimeHm } from '@quirenote/core/dates';
import { yieldSinceStart } from '@quirenote/core/derive';
import type { QuoteVerdict } from '@quirenote/core/inzhur/dcf';
import type { Asset } from '@quirenote/core/types';
import { amountInputSchema } from '@quirenote/core/schemas';
import type { ProvenanceChip } from './fetch-quotes';
import type { QuoteOffer } from './useQuoteFetch';
import { useFormat } from '../../hooks/useFormat';
import { useSettings } from '../../state/settings';
import { useT } from '../../i18n/useT';

// Provenance of the row's CURRENT draft value: `auto` (a fetch filled it), `manual` (the user's
// own, which a fetch never overwrites) or `stale` (the last-good cache). Wave 11's C2: the glyph's
// shape and tone carry it and the word stays `ink`; `auto` is `info`, since a fetch is no gain.

/** The fill's stagger: each row 50 ms after the one above it (tables.md «Перенесено»). */
const fillDelay = (index: number) => index * 50;

/** The accrual ghost's fade-out on the first keystroke, as its `duration-150` draws it. */
const GHOST_EXIT_MS = 150;

function ProvenanceChipPill({
  chip,
  fill,
  index,
}: {
  chip: ProvenanceChip;
  fill: number | undefined;
  index: number;
}) {
  const f = useFormat();
  const t = useT();
  const [Glyph, tone] =
    chip.chip === 'auto'
      ? ([RefreshCw, 'text-info'] as const)
      : chip.chip === 'stale'
        ? ([Clock, 'text-warn'] as const)
        : ([Pencil, 'text-muted'] as const);
  const accrual = chip.chip === 'auto' && chip.note === 'accrual';
  // The fill's chip, not one the user's own value or an accepted accrual put there since.
  const filled = fill !== undefined && chip.chip !== 'manual' && !accrual;
  return (
    <>
      <span
        // Keyed by the fill's number, so the next fill zooms it in again.
        key={filled ? `fill-${fill}` : chip.chip}
        title={accrual ? t.dailyQuotes.provenance.accrual : t.dailyQuotes.provenance[chip.chip]}
        // Reduced motion keeps the delay, so the chip waits visible instead of blank.
        className={`inline-flex animate-in items-center gap-[5px] text-label font-semibold text-ink zoom-in-95 fade-in ${
          filled ? 'duration-200 fill-mode-backwards motion-reduce:fill-mode-none' : 'duration-150'
        }`}
        style={filled ? { animationDelay: `${fillDelay(index)}ms` } : undefined}
      >
        <Glyph size={12} strokeWidth={2.25} aria-hidden className={`shrink-0 ${tone}`} />
        {chip.chip === 'stale'
          ? t.dailyQuotes.chip.asOf(f.dateShort(kyivDateIso(new Date(chip.at))))
          : t.dailyQuotes.chip[chip.chip]}
      </span>
      {chip.chip === 'auto' && (
        <span className="text-label text-muted">
          {accrual
            ? t.dailyQuotes.chip.accrual
            : t.dailyQuotes.chip.fetched(kyivTimeHm(new Date(chip.at)))}
        </span>
      )}
    </>
  );
}

// The shared "proposed value" line under an input: one DASHED ghost pill —
// dashed = proposed, the phase's binding visual rule — plus a dismiss ✕.
function OfferLine({
  label,
  dismissLabel,
  stale = false,
  enter = true,
  onAccept,
  onDismiss,
}: {
  label: string;
  dismissLabel: string;
  stale?: boolean;
  /** False where a `Reveal` already fades the line in, so it does not fade twice. */
  enter?: boolean;
  onAccept: () => void;
  onDismiss: () => void;
}) {
  return (
    // NOT A BUTTON VARIANT: the offer pill is wave 22's signed O1, dashed because it suggests a
    // value rather than commanding (controls-and-overlays.md), which no variant draws.
    // The right gutter aligns the pill under the input column; below `sm` the row is
    // already stacked, so the pill takes the full width instead of wrapping inside a
    // narrower box.
    <div
      className={`flex items-center justify-end gap-2 pr-0 sm:pr-[68px] ${
        enter ? 'animate-in duration-300 fade-in slide-in-from-top-1' : ''
      }`}
    >
      <button
        type="button"
        onClick={onAccept}
        className={`${TAP_44} rounded-[7px] border border-dashed px-3 py-1 text-small transition-control active:scale-[.97] ${
          stale
            ? 'border-warn text-warn hover:bg-page'
            : 'border-field-border text-ink hover:border-ink hover:bg-page'
        }`}
      >
        {label}
      </button>
      {/* A REAL 44px box, not `TAP_44`. This ✕ draws no fill and no border, so growing
          the box moves nothing visually — and it is what stops the two controls
          fighting. With the overlay it reached across the gap and onto the accept
          button; being later in DOM order at the same z-index it won, so a tap on the
          accept button's own edge DISCARDED the fetched quote. A real box is laid out,
          so the gap holds. */}
      <button
        type="button"
        aria-label={dismissLabel}
        onClick={onDismiss}
        className={`${TAP_44_BOX} p-1 text-muted opacity-85 transition-control hover:opacity-100 active:scale-[.97]`}
      >
        <X size={11} strokeWidth={2.75} />
      </button>
    </div>
  );
}

// The no-silent-overwrite rule made visible: the fetched number is OFFERED under
// the input of a row the user typed, never applied.
function UseFetchedOffer({
  offer,
  enter,
  onAccept,
  onDismiss,
}: {
  offer: QuoteOffer;
  enter?: boolean;
  onAccept: () => void;
  onDismiss: () => void;
}) {
  const f = useFormat();
  const t = useT();
  const value = f.num(offer.value);
  return (
    <OfferLine
      label={
        offer.stale
          ? t.dailyQuotes.useCached(value, f.dateShort(kyivDateIso(new Date(offer.at))))
          : t.dailyQuotes.useFetched(value)
      }
      dismissLabel={t.dailyQuotes.keepMyValue}
      stale={offer.stale}
      enter={enter}
      onAccept={onAccept}
      onDismiss={onDismiss}
    />
  );
}

/**
 * What the pricing model makes of the provider's own quote.
 *
 * Read-only, and it never touches the number: the provider's value stands as the
 * observed fact even when it is days old. This only says so out loud.
 *
 * `consistent` renders NOTHING. A line that appears on every healthy row is
 * noise, and noise is what stops anyone reading the one row that matters.
 */
function ModelNote({ verdict }: { verdict: QuoteVerdict }) {
  const t = useT();
  const f = useFormat();
  if (verdict.state === 'consistent' || verdict.state === 'not_applicable') return null;

  if (verdict.state === 'stale') {
    const { daysStale, date, atWindowEdge } = verdict.fit;
    return (
      <div className="animate-in text-small text-muted duration-300 fade-in">
        {t.dailyQuotes.model.stale(daysStale, atWindowEdge, f.dateShort(date))}
      </div>
    );
  }

  // Deliberately NOT phrased as "the yield was revised". The two readings — a
  // re-priced bond or a quote staler than a fortnight — cannot be told apart from
  // a single price, so the number is offered and the conclusion left to the reader.
  if (verdict.state === 'revised') {
    return (
      <div className="animate-in text-small text-warn duration-300 fade-in">
        {t.dailyQuotes.priceDoesNotFit(
          f.pctPlain(verdict.publishedPct, 2),
          f.pctPlain(verdict.impliedPct, 2),
        )}
      </div>
    );
  }

  // `unexplained` is the loudest thing the model can say — no yield at all
  // reproduces this price — so it must not share a muted line with the two benign
  // reasons.
  if (verdict.reason === 'unexplained') {
    return (
      <div className="animate-in text-small text-neg duration-300 fade-in">
        {t.dailyQuotes.model.unexplained}
      </div>
    );
  }

  return (
    <div className="animate-in text-small text-faint duration-300 fade-in">
      {t.dailyQuotes.model.tooCloseToMaturity}
    </div>
  );
}

export function QuoteRow({
  asset,
  index = 0,
  raw,
  yesterday,
  chip,
  fill,
  offer,
  verdict,
  suggestion,
  onChange,
  onAcceptOffer,
  onDismissOffer,
  onAcceptSuggestion,
  onDismissSuggestion,
}: {
  asset: Asset;
  /** The row's place in the list, which staggers a fill. */
  index?: number;
  raw: string | undefined; // undefined = untouched (not yet prefilled or typed)
  yesterday: number | undefined;
  chip: ProvenanceChip | undefined;
  /** The number of the last fill that wrote this row; a new one plays the fill's motion. */
  fill?: number;
  offer: QuoteOffer | undefined;
  /** Model reading of the provider's quote; undefined = no check possible. */
  verdict: QuoteVerdict | undefined;
  /** Accrual ghost — already gated by the toggle and the dismissal upstream. */
  suggestion: number | undefined;
  onChange: (v: string) => void;
  onAcceptOffer: () => void;
  onDismissOffer: () => void;
  onAcceptSuggestion: () => void;
  onDismissSuggestion: () => void;
}) {
  const f = useFormat();
  const t = useT();
  const language = useSettings((s) => s.language);
  const parsed = raw !== undefined ? amountInputSchema(language).safeParse(raw) : undefined;
  const filled = parsed?.success === true;
  const delta =
    filled && yesterday !== undefined ? yieldSinceStart(parsed.data, yesterday) : undefined;
  // The ghost lives only while the row has NO draft of its own. A ghost is not a
  // draft: it is never counted in "N of M filled", never shows a delta and never
  // saves.
  const ghost = raw === undefined || raw.trim() === '' ? suggestion : undefined;
  const ghostId = `quote-${asset.id}-suggested`;
  // The offer last shown, held while it folds away, so the press that retires it does not cut it.
  const [shownOffer, setShownOffer] = useState(offer);
  if (offer !== undefined && offer !== shownOffer) setShownOffer(offer);
  // The ghost last shown, held while it fades out, so the keystroke that retires it does not cut it.
  const [shownGhost, setShownGhost] = useState(ghost);
  if (ghost !== undefined && !Object.is(ghost, shownGhost)) setShownGhost(ghost);
  const ghostLeaving = ghost === undefined && shownGhost !== undefined;
  const ghostMotion = ghostLeaving
    ? 'animate-out fill-mode-forwards fade-out duration-150'
    : 'animate-in fade-in duration-300';
  // On a timer, not `animationend`, which never lands in a throttled tab (*Interaction rules*).
  useEffect(() => {
    if (!ghostLeaving) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(() => setShownGhost(undefined), reduce ? 0 : GHOST_EXIT_MS);
    return () => clearTimeout(timer);
  }, [ghostLeaving]);

  // A fill fades the input's text in. The input is never remounted for it: it may hold focus.
  // A row that mounts already filled was filled before this visit, so it plays nothing.
  const input = useRef<HTMLInputElement>(null);
  const playedFill = useRef(fill);
  useLayoutEffect(() => {
    if (fill === playedFill.current) return;
    playedFill.current = fill;
    if (fill === undefined || !input.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    input.current.animate([{ color: 'transparent' }, {}], {
      duration: 200,
      delay: fillDelay(index),
      easing: EASE_SOFT,
      fill: 'backwards',
    });
  }, [fill, index]);
  // A non-empty draft the schema refuses. Named here so the row says so, instead
  // of the value silently vanishing from the saved day. A blank is not one.
  const unreadable = raw !== undefined && raw.trim() !== '' && parsed?.success === false;
  const errorId = `quote-${asset.id}-error`;

  return (
    // A ROW OF THE ONE GLASS CARD, not a card of its own (tables.md § Signed, Q2): nested at r16
    // inside the card's 8 px, every second row tinted, so the offer line below sits in that tint.
    <div className="flex flex-col gap-2 rounded-2xl px-5 py-3.5 even:bg-ink/3">
      {/* TWO LINES BELOW THE BREAKPOINT: the single wrapping row is a desktop shape —
          at 360 it left the input too little for a 16px value, so the number the
          screen exists to type was being clipped by its own field.
          `basis-[calc(100%-60px)]` is deliberately a few pixels short with `flex-1`
          growing it back: the line has to be FULL for the three that follow to wrap
          together, and rounding down is what guarantees that on a sub-pixel width. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 max-md:gap-x-2">
        <AssetAvatar code={asset.code} colorKey={asset.colorKey} size={48} />
        <div className="min-w-[110px] flex-1 break-words max-md:basis-[calc(100%-60px)]">
          <div className="text-body font-semibold">{asset.name}</div>
          <div className="flex flex-wrap items-center gap-1.5 text-small text-muted">
            <span className="font-mono">
              {yesterday !== undefined ? t.dailyQuotes.yesterdayValue(f.money(yesterday)) : '—'}
            </span>
            {chip !== undefined && <ProvenanceChipPill chip={chip} fill={fill} index={index} />}
          </div>
        </div>
        {shownGhost !== undefined && (
          <span className={`flex-none text-label-caps text-faint uppercase ${ghostMotion}`}>
            {t.dailyQuotes.chip.suggested}
          </span>
        )}
        {/* The ghost is real text rendered OVER the input's empty value, never a
            placeholder — a placeholder vanishes on focus and could never be told apart
            from yesterday's hint. */}
        <div className="relative flex max-w-[160px] min-w-[90px] flex-1 items-center max-md:max-w-none">
          <NumberField
            ref={input}
            id={`quote-${asset.id}`}
            name={`quote-${asset.id}`}
            title={ghost !== undefined ? t.dailyQuotes.provenance.ghost : undefined}
            // A DELIBERATE GEOMETRY EXCEPTION below the breakpoint, radius recomputed from
            // the new box. This is the control of the daily ritual, so a bigger target here
            // is the design rather than a concession.
            className={fieldVariants({
              fill: 'card',
              edge: unreadable
                ? 'invalid'
                : filled
                  ? 'saved'
                  : ghost !== undefined
                    ? 'proposed'
                    : 'quiet',
              className: 'w-full px-3 text-right text-body max-md:h-11 max-md:rounded-[11px]',
            })}
            value={raw ?? ''}
            placeholder={
              shownGhost === undefined && yesterday !== undefined ? f.num(yesterday) : undefined
            }
            onChange={onChange}
            aria-label={`${asset.name} quote`}
            aria-invalid={unreadable || undefined}
            aria-describedby={unreadable ? errorId : ghost !== undefined ? ghostId : undefined}
          />
          {shownGhost !== undefined && (
            <span
              id={ghostId}
              className={`pointer-events-none absolute right-3 font-mono text-body text-muted ${ghostMotion}`}
            >
              {f.num(shownGhost)}
            </span>
          )}
        </div>
        <span
          key={delta ?? 'empty'}
          className={
            'w-[52px] animate-in text-right font-mono text-small font-bold duration-150 zoom-in-95 fade-in ' +
            (delta === undefined ? 'text-faint' : delta < 0 ? 'text-neg' : 'text-pos')
          }
        >
          {delta === undefined ? '—' : f.pctFit(delta)}
        </span>
      </div>
      {unreadable && (
        <span
          id={errorId}
          className="animate-in text-right text-small text-neg duration-200 fade-in slide-in-from-top-1"
        >
          {t.dailyQuotes.unreadable}
        </span>
      )}
      {verdict !== undefined && <ModelNote verdict={verdict} />}
      <Reveal
        show={offer !== undefined}
        inMs={300}
        outMs={220}
        distance={1}
        outerClassName="-mt-2"
        className="mt-2"
      >
        {shownOffer !== undefined && (
          // A pill that is leaving answers no press: the offer is settled already.
          <UseFetchedOffer
            offer={shownOffer}
            enter={false}
            onAccept={offer !== undefined ? onAcceptOffer : () => {}}
            onDismiss={offer !== undefined ? onDismissOffer : () => {}}
          />
        )}
      </Reveal>
      {offer === undefined && ghost !== undefined && (
        <OfferLine
          label={t.dailyQuotes.useSuggested(f.num(ghost))}
          dismissLabel={t.dailyQuotes.dismissSuggestion}
          onAccept={onAcceptSuggestion}
          onDismiss={onDismissSuggestion}
        />
      )}
    </div>
  );
}
