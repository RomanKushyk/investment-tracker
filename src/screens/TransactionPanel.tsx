import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarClock, Plus, TriangleAlert, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';

import { AssetFormFields } from '../components/forms/AssetForm';
import { assetFormDefaults } from '../components/forms/asset-form';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { fieldVariants } from '../components/ui/field-variants';
import { Reveal } from '../components/ui/Reveal';
import { Scroller } from '../components/ui/Scroller';
import { LEDGER_RADIUS } from '../components/ui/scroller-geometry';
import { DatePicker } from '../components/ui/DatePicker';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { Select } from '../components/ui/Select';
import {
  TABLE,
  TBODY,
  TD_LINE,
  TD_UNDER,
  TD_UNDER_BESIDE,
  TH,
  THEAD,
  TH_NUM,
} from '../components/ui/table-anatomy';
import { TAP_44_BOX } from '../components/ui/tap-target';
import {
  toastWriteFailure,
  useDeleteTransaction,
  useRecordTransaction,
  useView,
} from '../hooks/queries';
import { selectLedgerForm } from '../hooks/slices';
import { rollbackNextCoupon } from '@quirenote/core/accrual';
import { assetFromForm } from '@quirenote/core/asset-builder';
import { NumberField } from '../components/ui/NumberField';
import { COLOR_KEYS } from '@quirenote/core/colors';
import { inputValue } from '@quirenote/core/money';
import { todayIso } from '@quirenote/core/dates';
import {
  UNREADABLE,
  assetFormSchema,
  transactionSchema,
  type AssetFormInput,
  type AssetFormValues,
  type TransactionFormInput,
  type TransactionFormValues,
} from '@quirenote/core/schemas';
import { convertTypedAmount, priceParts } from '@quirenote/core/transaction-price';
import {
  isPayout,
  movesPosition,
  targetsAsset,
  type Asset,
  type Transaction,
  type TxType,
} from '@quirenote/core/types';
import { shortLabel } from './daily-quotes/quotes';
import { useSettings } from '../state/settings';
import { useFormat } from '../hooks/useFormat';
import { rowAhead, useRowsAhead } from '../hooks/useRowsAhead';
import { useT } from '../i18n/useT';
import { useDocumentTop } from '../hooks/useDocumentTop';
import { useIsDesktop } from '../hooks/useIsDesktop';

// ORDER is a design decision and stays here; the LABELS are looked up, because
// they are language-dependent and the order is not.
const TYPE_ORDER: TxType[] = [
  'buy',
  'sell',
  'deposit',
  'withdrawal',
  'dividend_accrual',
  'interest_payout',
  'reinvest',
  'redemption',
];

// The Recent rows use "Coupon" for interest_payout where the Type select spells
// out "Interest payout"; the other eight share their select label.

// Each field's `invalid` edge is not decoration: without it the form's own summary
// ("check the highlighted fields") points at nothing.
// `min-w-0` IS LOAD-BEARING SINCE THE ROW BECAME A SUBGRID. An `<input>` has an
// intrinsic min-content width and a grid item's `min-width` is `auto`, so the
// cell's column sizes to that instead of to the cell and everything in it hangs
// past its box. A `flex flex-col` cell never had this — the floor applies to the
// MAIN axis, and there the main axis was vertical.
const INPUT = 'min-w-0 px-3 text-body text-ink';

// The amount's own ids, so the error is LINKED to the input rather than folded into its name.
const AMOUNT_ID = 'tx-amount';
const AMOUNT_LABEL_ID = 'tx-amount-label';
const AMOUNT_ERROR_ID = 'tx-amount-error';
const QUANTITY_ID = 'tx-quantity';
const QUANTITY_ERROR_ID = 'tx-quantity-error';
const WITHHOLDING_ID = 'tx-withholding';
const WITHHOLDING_ERROR_ID = 'tx-withholding-error';
const NOTE_ID = 'tx-note';
const NOTE_ERROR_ID = 'tx-note-error';

export function TransactionPanel() {
  const ledgerRef = useDocumentTop('--ledger-top');
  const desktop = useIsDesktop();
  const f = useFormat();
  const t = useT();
  const language = useSettings((state) => state.language);
  // BUILT ONCE PER LANGUAGE, not once per render: as bare calls in the component
  // body these rebuilt the whole zod tree on every `useWatch` change and every
  // query settle, and the language changes at most once a session.
  const txSchema = useMemo(() => transactionSchema(language), [language]);
  // The asset form takes the language for the same reason: `expectedPct` is an
  // UNBOUNDED percent, so a Ukrainian `16,400` read under the English grouping
  // rule stores 16400 with nothing to catch it.
  const newAssetSchema = useMemo(() => assetFormSchema('create', language), [language]);
  const { assets, transactions } = useView(selectLedgerForm);
  const recordTransaction = useRecordTransaction();
  const deleteTransaction = useDeleteTransaction();
  // WHICH ROW IS ASKING — one id, because two rows asking at once is a state the screen has no use for.
  const [confirmingId, setConfirmingId] = useState<string | undefined>(undefined);
  // A row dated after today counts in no figure, so the ledger marks it until its day.
  const rows = useRowsAhead();

  const form = useForm<TransactionFormInput, unknown, TransactionFormValues>({
    // THE LANGUAGE IS A PARSE RULE HERE, not only a display one: a lone comma is the
    // decimal mark in Ukrainian and a thousands mark in English, and the unit price
    // and the count are the fields a Ukrainian typist writes with three decimals — the
    // one shape the normalizer cannot disambiguate alone.
    resolver: zodResolver(txSchema),
    defaultValues: {
      date: todayIso(),
      type: 'buy',
      assetId: '',
      amount: '',
      quantity: '',
      taxWithheld: '',
      note: '',
      // Total is the default because it is what every provider statement quotes; per-unit is the deliberate switch.
      priceMode: 'total',
    },
  });

  // The quick-create sub-form is the standalone AssetForm's fields on their own
  // form instance, validated only when Asset = "+ New asset…". The record itself
  // stays the atomic recordTransaction(tx, newAsset).
  const assetForm = useForm<AssetFormInput, unknown, AssetFormValues>({
    resolver: zodResolver(newAssetSchema),
    defaultValues: assetFormDefaults(f),
  });

  // `useWatch`, not `form.watch`: the latter returns a function React Compiler
  // cannot memoize safely, so it skipped memoizing this whole component.
  const assetId = useWatch({ control: form.control, name: 'assetId' });
  // Units belong only to rows that move a position — `transaction_quantity_absent_ck` shown as UI.
  const txType = useWatch({ control: form.control, name: 'type' });
  const priceMode = useWatch({ control: form.control, name: 'priceMode' });
  const takesUnits = movesPosition(txType);
  // A withholding belongs only to a distribution — `transaction_tax_absent_ck` shown as UI.
  const takesWithholding = isPayout(txType);
  // A deposit and a withdrawal cross the PORTFOLIO's edge, not an asset's, so the picker has nothing to ask.
  const needsAsset = targetsAsset(txType);
  // TWO QUESTIONS, and conflating them cost a half-typed asset. `pickedNew` is
  // where the PICKER is; `isNewAsset` is whether quick-create is in play, which
  // also needs the type to want an asset. Only the second gates the panel and
  // `onSubmit`; the RESET below keys off the first, because a glance at «Поповнення»
  // must not discard a name and code already typed.
  const pickedNew = assetId === 'new';
  const isNewAsset = needsAsset && pickedNew;

  useEffect(() => {
    if (!form.getValues('assetId') && assets.length > 0) {
      form.setValue('assetId', assets[0].id);
    }
  }, [assets, form]);

  // THE ERROR, NOT THE VALUE. The asset field hides on a type that targets none,
  // and a hidden field carrying a red border feeds the submit summary a highlight
  // nobody can see.
  //
  // The VALUE deliberately stays, and clearing-and-restoring it here cannot work
  // on this control: the effect's write lands, then the freshly mounted Radix
  // `Select` reports its own empty value through `field.onChange`.
  // `transactionSchema` blanks the field for these types on the way out instead,
  // which needs no timing to be right.
  useLayoutEffect(() => {
    if (!needsAsset) form.clearErrors('assetId');
  }, [needsAsset, form]);

  // Reset the sub-form whenever it leaves play, so stale values never linger into a later round.
  useEffect(() => {
    if (!pickedNew) assetForm.reset(assetFormDefaults(f));
  }, [pickedNew, assetForm, f]);

  // The units field HIDES on a type that moves no position, and a hidden field
  // holding a value is an invisible error: `transactionSchema` refuses a quantity
  // on a payout, so the failure would point at a control nobody can see. The mode
  // goes back to `total` with it, so the amount can never be left meaning "per
  // unit" with no count to multiply by.
  // THE NUMBER MOVES WITH THE LABEL; the arithmetic is `convertTypedAmount`'s. The
  // result is STORED, not shown — `NumberField` groups it for whichever language
  // is on screen.
  const convertAmount = useCallback(
    (to: 'total' | 'unit') => {
      const typed = form.getValues('amount');
      if (typed.trim() === '') return;
      const next = convertTypedAmount(typed, form.getValues('quantity') ?? '', to, language);
      form.setValue('amount', next === undefined ? '' : inputValue(next), {
        shouldValidate: form.formState.isSubmitted,
      });
    },
    [form, language],
  );

  useEffect(() => {
    if (takesUnits) return;
    // CONVERT BEFORE CLEARING THE COUNT — it is what the conversion divides by, and
    // a per-unit price left behind is recorded as a deposit's total.
    if (form.getValues('priceMode') === 'unit') convertAmount('total');
    form.setValue('quantity', '');
    form.setValue('priceMode', 'total');
    form.clearErrors('quantity');
    // BOTH, because the underflow path sets them as a pair: what failed there was
    // the PRODUCT, and on a type with no product the amount's red border outlived
    // the reason for it.
    form.clearErrors('amount');
  }, [takesUnits, form, convertAmount]);

  // THE WITHHOLDING LEAVES WITH ITS ERROR, for the reason the units above give:
  // the schema REFUSES a withholding on a type that takes none rather than
  // normalizing it away, so the refusal would point at a control off screen.
  useEffect(() => {
    if (takesWithholding) return;
    form.setValue('taxWithheld', '');
    form.clearErrors('taxWithheld');
  }, [takesWithholding, form]);

  // `handleSubmit` AWAITS the zod resolver, and the quick-create branch awaits a
  // second nested one, so two presses can both land inside that window — each
  // minting its own id, and on quick-create building the asset twice.
  // `disabled={isPending}` cannot cover it: nothing is pending yet. A ref latch
  // round the whole submit path, as the coupon card already does.
  const inFlight = useRef(false);

  function record(values: TransactionFormValues, newAsset: Asset | undefined) {
    // `amount` is ALWAYS the total ₴ the transaction moved, whichever way it was
    // typed: the toggle changes what the user enters, never what is stored.
    // `undefined` MEANS THERE IS NO ROW TO RECORD, and it is the only refusal. A
    // price that merely underflowed is NOT this case — that is a recordable row
    // with no stored price, the shape every row written before this had.
    const parts = priceParts(values);
    if (parts === undefined) {
      // BOTH FIELDS, because what failed is their PRODUCT — highlighting only the
      // amount tells a user who typed a sane price to look at the number that is fine.
      // `type: 'product'` IS READ BY BOTH ERROR RENDERERS; without it they fall
      // through to "must be a positive number" for two positive values.
      form.setError('amount', { type: 'product' });
      form.setError('quantity', { type: 'product' });
      releaseLatch();
      return;
    }
    const { amount, unitPrice } = parts;
    const tx: Transaction = {
      id: crypto.randomUUID(),
      date: values.date,
      type: values.type,
      assetId: newAsset ? newAsset.id : values.assetId,
      amount,
      // Spread rather than assigned: an absent field is ABSENT from the row, never a key
      // holding `undefined`.
      ...(values.quantity === undefined ? {} : { quantity: values.quantity }),
      ...(unitPrice === undefined ? {} : { unitPrice }),
      // The note needs it MOST: the schema turns a blank field into `undefined`, and
      // assigning that stores a present key holding nothing — `transaction_note_ck`
      // spells none as NULL and the backup envelope refuses `''`.
      ...(values.taxWithheld === undefined ? {} : { taxWithheld: values.taxWithheld }),
      ...(values.note === undefined ? {} : { note: values.note }),
    };
    recordTransaction.mutate(
      { tx, newAsset },
      {
        onSuccess: () => {
          releaseLatch();
          toast.success(t.transaction.recordedToast);
          // WHAT THE USER CHOSE SURVIVES THE RESET, and only the amount clears.
          // `assets[0]?.id` was read from the render that submitted, so recording three
          // coupons re-picked the first asset every time, and on quick-create the
          // just-made asset was not in that array at all.
          form.reset({
            date: values.date,
            type: values.type,
            // `assetId` — THE WATCHED VALUE FROM THE SUBMITTING RENDER, not a `getValues`
            // read. `values.assetId` cannot serve: the transform has blanked it on a
            // portfolio-level type. Nor can the control be re-read here, because
            // `handleSubmit` AWAITS the resolver and a picker moved inside that window would
            // be restored over the choice the row was written with.
            assetId: newAsset ? newAsset.id : assetId,
            amount: '',
            // The COUNT clears with the amount — it is per-transaction. The MODE survives,
            // like the type and the asset: it is how this user reads their statements.
            quantity: '',
            // BOTH CLEAR WITH THE AMOUNT: a withholding is per-payout and a note is per row,
            // so carrying either over attaches the last row's facts to the next one.
            taxWithheld: '',
            note: '',
            priceMode: values.priceMode,
          });
          // THE ERRORS, NOT THE VALUES. A full `assetForm.reset` here wipes a half-typed
          // asset whenever a row is recorded that did not use the sub-form. What no effect
          // covers is a failed quick-create press whose red borders outlive a LATER
          // successful submit — the picker never moved, so nothing cleared them.
          //
          // `reset` WITH `keepValues`, not `clearErrors`, and the difference is
          // `isSubmitted`: `clearErrors` leaves that flag set, so the sub-form stays in
          // re-validate-on-change and the next keystroke can light a field red on a form
          // nobody has submitted since.
          //
          // `keepDirty` IS NOT OPTIONAL. With `formValues` undefined and no dirty flag RHF
          // falls through to `dirtyFields: {}`, and `AssetForm` gates the Name→Code
          // derivation on `!dirtyFields.code` — so wiping it makes a hand-typed «Код»
          // start being overwritten again.
          assetForm.reset(undefined, {
            keepValues: true,
            keepDefaultValues: true,
            keepDirty: true,
          });
        },
        onError: (error) => {
          releaseLatch();
          toastWriteFailure(error, t.transaction.failedToast);
        },
      },
    );
  }

  // Released by the write's outcome or by either form refusing — a latch never lowered disables the form for the session.
  const releaseLatch = () => {
    inFlight.current = false;
  };

  function removeTransaction(tx: Transaction) {
    // A CONFIRMED COUPON GETS ITS OCCURRENCE BACK. The card's confirm writes the
    // payout AND rolls `asset.nextCoupon` forward, and `nextUnsettledCoupon` walks
    // the grid FORWARD, so deleting only the transaction loses the occurrence from
    // the ledger, the due cards, the reminders and income at once. The pointer moves
    // only through a confirm, and a delete is that confirm taken back; the
    // arithmetic is `rollbackNextCoupon`. BOTH GO IN THE ONE REQUEST, so a refused one
    // leaves the row, the pointer and the toast as they were.
    const asset = assetById.get(tx.assetId);
    const reopened =
      asset === undefined
        ? undefined
        : rollbackNextCoupon(
            asset,
            tx,
            transactions.filter((t) => t.id !== tx.id),
          );
    deleteTransaction.mutate(
      {
        id: tx.id,
        ...(asset !== undefined && reopened !== undefined
          ? { reopen: { assetId: asset.id, nextCoupon: reopened } }
          : {}),
      },
      {
        onSuccess: () => {
          setConfirmingId(undefined);
          toast.success(
            reopened === undefined
              ? t.transaction.delete.doneToast
              : t.transaction.delete.couponReopenedToast,
          );
        },
        // The row stays in its asking state on failure, so the answer is still one press away.
        onError: (error) => toastWriteFailure(error, t.transaction.delete.failedToast),
      },
    );
  }

  function onSubmit(values: TransactionFormValues) {
    if (isNewAsset) {
      // Both forms must pass; assetForm.handleSubmit surfaces the sub-form's field
      // errors and only calls through when it validates.
      void assetForm.handleSubmit(
        (assetValues) => {
          record(values, assetFromForm(assetValues, values.date, assets.length));
        },
        // The sub-form refused, so nothing will settle to release the latch.
        releaseLatch,
      )();
      return;
    }
    record(values, undefined);
  }

  // THE FULL LEDGER, newest first. The last-three cap existed because this panel
  // was a guest on `/`; on a route of its own the history is the point, and the
  // list scrolls inside its own box.
  const ledger = [...transactions].reverse();
  const assetById = new Map(assets.map((a) => [a.id, a]));

  // A RECORD IS BUILT ONCE AND SET IN THE SHELL THAT IS MOUNTED, so every rule below — the ask,
  // the ✕, the chip line, the withholding, the note — is written in one place for both widths.
  const records = ledger.map((tx) => {
    // THE TYPE DECIDES, NOT THE ID. Three doors stopped WRITING a borrowed asset
    // onto a portfolio-level row; none of them touches a row already in the store
    // and nothing migrates it, so an older deposit still names whichever asset the
    // picker happened to be showing. Asking the type makes the display right for
    // what is stored as well as for what is written from now on.
    //
    // `removeTransaction`'s lookup is deliberately left alone: `rollbackNextCoupon`
    // refuses anything but an `interest_payout` on its own asset.
    const asset = targetsAsset(tx.type) ? assetById.get(tx.assetId) : undefined;
    const asking = confirmingId === tx.id;
    const ahead = rowAhead(tx.date, rows.mark, rows.today);
    const label = `${
      tx.type === 'interest_payout' ? t.transaction.recentCoupon : t.transaction.types[tx.type]
    } · ${asset ? shortLabel(asset) : t.transaction.portfolioRow}`;
    // THE COUNT, AND ONLY WHERE ONE IS POSSIBLE. The fetch reports which assets it
    // had to value from a stale stored total, and this is where that report is
    // acted on. `movesPosition` GATES IT, because absence has to mean something: on
    // a deposit or a payout there is no count to miss, and a blank there would read
    // the same as the gap being hunted.
    const units = movesPosition(tx.type)
      ? tx.quantity === undefined
        ? '—'
        : f.units(tx.quantity)
      : undefined;
    // Bold once the row counts, as a scheduled row turns bold on its date in
    // YNAB's register; the chip is the second cue.
    const amount = (text: string) => (
      <strong
        className={`font-mono whitespace-nowrap text-ink ${ahead.narrow === 'in' ? 'max-xl:font-normal' : ''} ${ahead.wide === 'in' ? 'xl:font-normal' : ''}`}
      >
        {text}
      </strong>
    );
    // HOVER REVEALS IT ON A POINTER, because always-on glyphs on every row are
    // noise on a desktop and a hover-only control does not exist on a phone.
    // `focus-visible` keeps it reachable.
    //
    // ITS HIT AREA IS THE SHELL'S OWN. Below `md` a real 44 × 44 box. From `md` the drawn box
    // stays 20 px and an overlay fills its cell, which runs down the whole record, 44 wide: a 44
    // overlay at the rows' pitch would hand the next record's top to this ✕ (WCAG 2.2 SC 2.5.8).
    // *Two shells, one breakpoint*
    const glyph = (
      <button
        type="button"
        aria-label={t.transaction.delete.aria}
        data-delete-row={tx.id}
        onClick={() => setConfirmingId(tx.id)}
        className={`${TAP_44_BOX} p-1 text-faint opacity-0 transition-control group-hover/row:opacity-100 hover:text-neg focus-visible:opacity-100 active:scale-[.97] max-md:opacity-100 md:block md:after:absolute md:after:inset-y-0 md:after:right-0 md:after:w-11 md:after:content-[""]`}
      >
        <X size={12} strokeWidth={2.75} />
      </button>
    );
    // THE ROW ITSELF ASKS, and the question REPLACES the row — so the label, amount
    // and date it stood on are gone at the moment of confirming something
    // unrecoverable, where two coupons of one amount were indistinguishable. A
    // question, not an error: `ink`, with the glyph carrying the caution.
    const question = (
      <>
        <TriangleAlert aria-hidden size={13} strokeWidth={2.25} className="flex-none text-warn" />
        <span role="alert" className="min-w-0 flex-1 truncate text-ink">
          {t.transaction.delete.ask(f.money(tx.amount), f.dateShort(tx.date))}
        </span>
        {/* The variants' dense size, whose base carries `TAP_44`, not the squared
            `TAP_44_BOX`: «Видалити» has no wrap opportunity and would spill out of a
            44 × 44 box. `autoFocus` keeps the keyboard on the question it just asked —
            the ✕ unmounts in the same commit. */}
        <Button
          variant="outlineDanger"
          size="xs"
          autoFocus
          onClick={() => removeTransaction(tx)}
          disabled={deleteTransaction.isPending}
        >
          {t.transaction.delete.confirm}
        </Button>
        <Button variant="ghost" size="xs" onClick={() => setConfirmingId(undefined)}>
          {t.transaction.delete.cancel}
        </Button>
      </>
    );
    // WHAT THE RECORD SAYS BENEATH ITS FIGURES, inside its tint: the table's second row and the
    // list row's tail.
    const subLines = (
      <>
        {/* The chip's own line below `xl`, on every row so it folds as the sidebar's
            groups do; its innermost box holds the height a held line keeps once empty. */}
        {!asking && (
          <div
            className={`grid transition-[grid-template-rows] ease-soft xl:hidden ${ahead.open ? 'grid-rows-[1fr] duration-300' : 'grid-rows-[0fr] duration-220'}`}
          >
            <div inert={!ahead.open || undefined} className="min-h-0 overflow-hidden">
              <div className="flex min-h-[21px] items-start pt-0.5">
                {ahead.narrow && <AheadChip state={ahead.narrow} date={tx.date} />}
              </div>
            </div>
          </div>
        )}
        {/* THE WITHHOLDING, READ BACK. It was stored on the row and derived into three
            totals with no screen showing it as itself, so a figure small enough to pass
            `tax_withheld < amount` understated the tax and lifted the asset's XIRR with
            nothing to check it against a statement.

            A LINE OF ITS OWN, ABOVE THE NOTE, AND THAT IS THE CAP'S DOING: the note's
            character bound is a DRAWN number that `transaction_note_ck` enforces in SQL,
            derived from how it wraps at the row's width. Sharing the note's line would
            narrow it and re-derive that number.

            THE MINUS RATHER THAN THE WORD, measured rather than preferred: spelling
            «утримано» out overruns the row on a four-figure dividend, a sum this
            portfolio's REIT position reaches. `signedMoney` carries the U+2212 the app
            pins in one place. */}
        {!asking && tx.taxWithheld !== undefined && (
          <div className="mt-0.5 font-mono text-small text-muted">
            {t.transaction.withheldAndNet(
              f.signedMoney(-tx.taxWithheld),
              f.money(tx.amount - tx.taxWithheld),
            )}
          </div>
        )}
        {/* THE NOTE, AND NOTHING WHERE THERE IS NONE: the unannotated row is the normal
            one, and drawing a gap for it would cost every row to annotate a few.

            IT RUNS THE RECORD'S FULL WIDTH below `md`, and from `md` the width less the ✕
            column, whose cell runs down beside it so the ✕'s hit area is the whole
            record. Below `md` the ✕ is not reserved: that costs a fourth line at the
            narrow shell, which would move the cap — the width and the character bound
            are one decision. It wraps rather than truncating, because a note the row
            hides is a note nobody reads. */}
        {!asking && tx.note !== undefined && (
          <div className="mt-0.5 text-small [overflow-wrap:anywhere] text-muted">{tx.note}</div>
        )}
      </>
    );
    return desktop ? (
      <tbody key={tx.id} className={`${TBODY} animate-in duration-300 fade-in slide-in-from-top-1`}>
        <tr>
          {asking ? (
            <td colSpan={5} className={TD_LINE}>
              <div className="flex items-center gap-2.5">{question}</div>
            </td>
          ) : (
            <>
              {/* From `xl` the chip follows the label's text on the line; below, the line under
                  the row carries it, for the row is too narrow for both. */}
              <td data-ledger-label className={`${TD_LINE} whitespace-nowrap`}>
                <span className="flex items-center gap-2.5">
                  {label}
                  {ahead.wide && (
                    <AheadChip
                      state={ahead.wide}
                      date={tx.date}
                      className="hidden flex-none xl:inline-flex"
                    />
                  )}
                </span>
              </td>
              <td className={`${TD_LINE} w-px text-right font-mono whitespace-nowrap text-muted`}>
                {units ?? ''}
              </td>
              <td className={`${TD_LINE} w-px text-right`}>{amount(f.num(tx.amount))}</td>
              <td className={`${TD_LINE} w-px text-right font-mono whitespace-nowrap text-muted`}>
                {f.dateShort(tx.date)}
              </td>
              {/* The ✕'s cell runs down the record's rows, so its hit area is the whole record
                  however many lines sit under the row, and they run beside it. */}
              <td rowSpan={2} className={`${TD_LINE} relative w-px rounded-br-[9px] align-top`}>
                {glyph}
              </td>
            </>
          )}
        </tr>
        <tr>
          <td colSpan={asking ? 5 : 4} className={asking ? TD_UNDER : TD_UNDER_BESIDE}>
            {subLines}
          </td>
        </tr>
      </tbody>
    ) : (
      <div
        key={tx.id}
        data-ledger-row
        className="animate-in rounded-[9px] px-3 py-2 duration-300 fade-in slide-in-from-top-1 even:bg-ink/3"
      >
        {asking ? (
          <div className="flex items-center gap-2">{question}</div>
        ) : (
          // Line 1 is the label and the ✕, line 2 the figures, and the ✕ is one 44 box across both.
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2">
            <span data-ledger-label className="col-start-1 row-start-1 [overflow-wrap:anywhere]">
              {label}
            </span>
            <span className="col-start-2 row-span-2 row-start-1 self-center">{glyph}</span>
            <div data-ledger-line2 className="col-start-1 row-start-2 font-mono text-muted">
              {units !== undefined && (
                <>
                  <span className="whitespace-nowrap" title={t.transaction.quantity}>
                    {units}
                  </span>
                  <span aria-hidden="true"> · </span>
                </>
              )}
              {amount(f.money(tx.amount))}
              <span aria-hidden="true"> · </span>
              <span className="whitespace-nowrap">{f.dateShort(tx.date)}</span>
            </div>
          </div>
        )}
        {subLines}
      </div>
    );
  });

  return (
    <>
      {/* NO `px-5` HERE, and that is the Scroller's contract, not an omission.
          Passing `radius` opens the inline gutter from the ScrollArea ROOT, outside
          the scroll box, so a Card padding of its own would inset the rows a SECOND
          time and make the radius wrong on its own terms — a radius is measured at
          the Scroller's box. `py-4` stays: the gutter is inline only. ImportDialog.tsx
          carries the same warning. */}
      {/* THE WIDE COLUMN, and its width IS the grid track's — no cap of its own; the
          ledger card's comment below carries the ruling.

          THE HEIGHT CAP IS THE VIEWPORT'S AT `lg` AND UP. Side by side the card only
          has to leave the header and the page's own padding, so the PAGE stops
          scrolling while the column does. Below `lg` the cap is fixed — the card is
          stacked there, and 360 must not move.

          `--ledger-top` IS MEASURED: everything above the card is read off the layout
          rather than summed by hand (see `useDocumentTop`); the fallback in the `var()`
          survives only for the first paint, and the subtrahend beside it is this card's own
          `py-4` plus `main`'s `pb-12` — NOT `main`'s top, which the measurement already
          includes, being taken at this card's own box.

          `max()` FLOORS IT, because a `max-height` calc that resolves negative is
          clamped to zero, not ignored: a wide but very short window collapsed the
          card to an empty box with a scroll rail and eighteen invisible rows.

          THE HEIGHT EASES, because the `lg` media query flips DISCRETELY while the
          rail's width animates, so this box would otherwise snap mid-transition.

          AND THIS BOUNDS THE LEDGER ONLY. The form is uncapped deliberately: a tall
          FORM should scroll the page rather than trap its own submit button. */}
      {/* THE SIDE BLOCK — narrow beside the ledger, capped when the grid collapses,
          and never stretched into a settings page.

          IT LEADS IN THE DOM, and `lg:col-start-2` puts it on the right anyway. The
          opposite makes the phone's visual order disagree with its reading order — a
          keyboard or screen reader goes through every ledger row and delete button
          before the first field of the form it can see at the top (WCAG 2.4.3,
          1.3.2). Collapsed, the column IS the sequence. */}
      <Card
        radius={24}
        className="min-w-0 px-[23px] py-[21px] max-lg:max-w-[560px] lg:col-start-2 lg:row-start-1"
      >
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <div className="font-display text-h3">{t.transaction.title}</div>
          <span className="text-label-caps text-muted uppercase">{t.transaction.badge}</span>
        </div>
        <p className="mt-1 mb-3.5 text-small text-muted">{t.transaction.subtitle}</p>
        {/* THE LATCH IS CHECKED IN THE DOM EVENT: the earliest point a second press can
            be seen — `handleSubmit` has not begun awaiting the resolver — and a ref read
            inside a function handed to `handleSubmit` DURING RENDER is what
            `react-hooks/refs` refuses, correctly. */}
        <form
          onSubmit={(e) => {
            if (inFlight.current) {
              e.preventDefault();
              return;
            }
            inFlight.current = true;
            void form.handleSubmit(onSubmit, releaseLatch)(e);
          }}
          className="flex flex-col gap-2.5"
        >
          <div className="grid grid-cols-2 gap-2.5">
            <label className="flex flex-col gap-1 text-small text-muted">
              {t.transaction.date}
              <Controller
                control={form.control}
                name="date"
                render={({ field, fieldState }) => (
                  <DatePicker
                    value={field.value}
                    onChange={field.onChange}
                    invalid={fieldState.invalid}
                    className="w-full text-left"
                  />
                )}
              />
            </label>
            <label className="flex flex-col gap-1 text-small text-muted">
              {t.transaction.type}
              <Controller
                control={form.control}
                name="type"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    options={TYPE_ORDER.map((value) => ({
                      value,
                      label: t.transaction.types[value],
                    }))}
                  />
                )}
              />
            </label>
          </div>

          <Reveal show={needsAsset} className="flex min-w-0 flex-col">
            <label className="flex flex-col gap-1 text-small text-muted">
              {t.transaction.asset}
              <Controller
                control={form.control}
                name="assetId"
                render={({ field, fieldState }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    placeholder={t.transaction.assetPlaceholder}
                    // Reachable with no assets at all, or on a press before the view has been read:
                    // the schema refuses an empty id on a type that needs one.
                    invalid={fieldState.invalid}
                    options={[
                      { value: 'new', label: t.transaction.newAssetOption },
                      ...assets.map((a) => ({ value: a.id, label: a.name })),
                    ]}
                  />
                )}
              />
            </label>
          </Reveal>

          {/* A BARE `&&`, AND `Reveal` IS REFUSED HERE. It animates opacity and translate,
              never HEIGHT, so the wrapper holds its full height for the whole exit and the
              collapse becomes a bigger snap, later. The `!pickedNew` effect then lands on
              live DOM and blanks the fields mid-fade; RHF repaints «Назва» but not «Код»,
              so re-entering inside the window leaves the visible «Код» disagreeing with
              form state. And ten controls stay hit-testable and in the tab order while
              leaving, because `Reveal` marks nothing `inert`. What this panel wants is a
              HEIGHT animation plus an `inert` subtree, which belongs in `Reveal` itself.
              Do not re-wrap this without that. */}
          {isNewAsset && (
            <div className="animate-in duration-300 fade-in slide-in-from-top-2">
              <div className="flex flex-col gap-2.5 rounded-2xl border border-dashed border-faint p-3.5">
                <div className="flex items-center gap-2 text-label-caps text-pos-tint-text uppercase">
                  <Plus size={13} strokeWidth={2.75} />
                  {t.transaction.newAssetDetails}
                </div>
                <AssetFormFields
                  form={assetForm}
                  mode="create"
                  layout="inline"
                  avatarColorKey={COLOR_KEYS[assets.length % COLOR_KEYS.length]}
                />
              </div>
            </div>
          )}

          {/* THE ROW IS ALWAYS FULL. The amount shares it with whichever field the type
              brings — the count on a position-moving row, the withholding on a payout —
              and spans the whole row when the type brings neither, rather than sitting at
              half width beside a hole. `navigation-map.md` enumerates the shapes; what is
              asserted here is the invariant they all satisfy.

              BOTH CELLS AUTO-PLACE. The only placement rule is `col-span-2` on the AMOUNT,
              and it is written as a DEFAULT the two gates take back: a spanning cell cannot
              fit beside another, so the span alone is what decides whether the row holds one
              field or two.

              THE SPAN ASKS THE DOM, not `takesUnits`: the flag flips the instant the type
              changes, while the field is still on screen playing its leave animation, so a
              layout driven by it reflows twice. `:has` turns false only once the node is
              gone, so the cells re-place in ONE step.

              SUBGRID, three shared rows — label, control, error — so the cells align
              control-to-control whatever sits above them. AN `items-end` ROW WAS REFUSED:
              it pins the cells' BOTTOMS, which holds only until an error renders under one
              of them — on exactly the screen a user is looking at because something is
              wrong. Row 1 sizes itself to the taller label, which is also what ruled out
              equalising the label rows by hand.

              UNITS ARE REQUIRED on the types that take them. They were optional until the
              owner ruled otherwise: the coupon derivation is `rate × units`, so a buy
              recorded in the default `total` mode with this blank produced a bond with no
              coupon figure anywhere and no explanation. */}
          <div className="group grid grid-cols-2 grid-rows-[auto_auto_auto] gap-2.5">
            <Reveal show={takesUnits} className="row-span-3 grid min-w-0 grid-rows-subgrid gap-1">
              <label className="self-center text-small text-muted" htmlFor={QUANTITY_ID}>
                {t.transaction.quantity}
              </label>
              <Controller
                control={form.control}
                name="quantity"
                render={({ field, fieldState }) => (
                  <>
                    <NumberField
                      id={QUANTITY_ID}
                      className={fieldVariants({
                        fill: 'card',
                        edge: fieldState.invalid ? 'invalid' : 'rest',
                        className: INPUT,
                      })}
                      placeholder={t.transaction.quantityPlaceholder}
                      aria-invalid={fieldState.invalid || undefined}
                      aria-describedby={fieldState.invalid ? QUANTITY_ERROR_ID : undefined}
                      name={field.name}
                      ref={field.ref}
                      // `?? ''` because the schema takes an ABSENT quantity as "no units" too, which
                      // is what keeps a minimal transaction parseable. The input itself is always
                      // controlled.
                      value={field.value ?? ''}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                    />
                    {fieldState.error && (
                      <span
                        id={QUANTITY_ERROR_ID}
                        className="animate-in text-small text-neg duration-200 fade-in slide-in-from-top-1"
                      >
                        {fieldState.error.type === 'product'
                          ? t.transaction.productTooSmall
                          : (field.value ?? '').trim() === ''
                            ? t.transaction.quantityMissing
                            : fieldState.error.type === UNREADABLE
                              ? t.transaction.quantityUnreadable
                              : t.transaction.quantityNotPositive}
                      </span>
                    )}
                  </>
                )}
              />
            </Reveal>

            {/* NOT A `<label>` WRAPPER: a message inside the label becomes part of the
                input's accessible NAME, so submitting an empty field renames it instead of
                explaining itself. `htmlFor` + `aria-describedby` carries it as a description.
                ONE MESSAGE PER FAILURE: the amount schema refuses blank, zero, negative and
                non-numeric, and a single message told someone who typed `0` to enter the
                amount they had just typed. */}
            <div className="col-span-2 row-span-3 grid min-w-0 grid-rows-subgrid gap-1 group-has-[#tx-quantity]:col-span-1 group-has-[#tx-withholding]:col-span-1">
              {/* THE SEGMENT RIDES THE LABEL ROW, and the label wraps beside it rather than
                  clipping where the column is too narrow for both. */}
              <div className="flex items-center justify-between gap-2">
                <label
                  id={AMOUNT_LABEL_ID}
                  className="min-w-0 text-small text-muted"
                  htmlFor={AMOUNT_ID}
                >
                  {/* THE LABEL IS THE CONTRACT. A number meaning one thing while the field says
                      «Сума, ₴» is a worse defect than the one this fixes — silent, and in the
                      direction of recording a price as a total. */}
                  {priceMode === 'unit' ? t.transaction.amountUnit : t.transaction.amount}
                </label>
                {/* THE SAME `Reveal` THE UNITS FIELD USES, because these two appear and leave on
                    one condition: a bare `&&` had the track vanish in a single frame while the
                    field it governs was still gliding away. `distance={1}` because this one
                    moves inside a label row, and a shrinkable well would be squeezed before the
                    label beside it wraps. */}
                <Reveal show={takesUnits} distance={1} className="shrink-0">
                  <Controller
                    control={form.control}
                    name="priceMode"
                    render={({ field }) => (
                      // Named by the amount's label, which it switches. Radix reports a change
                      // only, never a press on the radio in effect, so each converts once.
                      <SegmentedControl
                        aria-labelledby={AMOUNT_LABEL_ID}
                        size="field"
                        value={field.value ?? 'total'}
                        onChange={(mode) => {
                          convertAmount(mode);
                          field.onChange(mode);
                        }}
                        options={[
                          {
                            value: 'total',
                            title: t.transaction.priceTotal,
                            label: (
                              <>
                                <span aria-hidden>Σ</span>
                                <span className="sr-only">{t.transaction.priceTotal}</span>
                              </>
                            ),
                          },
                          {
                            value: 'unit',
                            title: t.transaction.priceUnit,
                            label: (
                              <>
                                <span aria-hidden>1</span>
                                <span className="sr-only">{t.transaction.priceUnit}</span>
                              </>
                            ),
                          },
                        ]}
                      />
                    )}
                  />
                </Reveal>
              </div>
              <Controller
                control={form.control}
                name="amount"
                render={({ field, fieldState }) => (
                  <>
                    <NumberField
                      id={AMOUNT_ID}
                      className={fieldVariants({
                        fill: 'card',
                        edge: fieldState.invalid ? 'invalid' : 'rest',
                        className: INPUT,
                      })}
                      placeholder={t.transaction.amountPlaceholder}
                      aria-invalid={fieldState.invalid || undefined}
                      aria-describedby={fieldState.invalid ? AMOUNT_ERROR_ID : undefined}
                      name={field.name}
                      ref={field.ref}
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                    />
                    {fieldState.error && (
                      <span
                        id={AMOUNT_ERROR_ID}
                        className="animate-in text-small text-neg duration-200 fade-in slide-in-from-top-1"
                      >
                        {fieldState.error.type === 'product'
                          ? t.transaction.productTooSmall
                          : field.value.trim() === ''
                            ? t.transaction.amountMissing
                            : // The schema already said which, and reading it is what
                              // stops «has to be positive» over a «16,5», which is.
                              fieldState.error.type === UNREADABLE
                              ? t.transaction.amountUnreadable
                              : t.transaction.amountNotPositive}
                      </span>
                    )}
                  </>
                )}
              />
            </div>

            {/* THE WITHHOLDING TAKES THE SLOT «Одиниці» LEAVES — one layout rule with a
                second occupant. The mirror image, a withholding in the units slot, is
                refused on the rule rather than on taste: it would make the first column mean
                units on four types and a deduction on two. IT DOES NOT HOLD THE AMOUNT
                STILL — cells place in document order and the row's first occupant decides;
                what the placement settles is which field the amount is PAIRED with.

                A KNOWN TRANSIENT, ACCEPTED, AND TWO CURES REFUSED. Switching Buy → a payout
                flips `takesWithholding` at once while `Reveal` keeps the units mounted for
                their exit, so the units, the amount and this cell briefly share a two-column
                grid: this one auto-places in the FIRST column, under the units rather than
                beside them, and moves up AND ACROSS to the amount's side when they unmount.
                A `:has` gate that HID it instead is worse: `Reveal`
                unmounts in `onAnimationEnd`, and `display:none` means the exit animation
                never runs, so the field stays mounted forever and then REAPPEARS at full
                size on the next type that has no units. Taking it out of flow instead
                unmounts correctly but leaves the exiting copy positioned over the row it
                just left. So the transient stays; sequencing the two Reveals is the real
                fix. */}
            <Reveal
              show={takesWithholding}
              className="row-span-3 grid min-w-0 grid-rows-subgrid gap-1"
            >
              <label
                className="min-w-0 self-center truncate text-small text-muted"
                htmlFor={WITHHOLDING_ID}
              >
                {t.transaction.withholding}
              </label>
              <Controller
                control={form.control}
                name="taxWithheld"
                render={({ field, fieldState }) => (
                  <>
                    <NumberField
                      id={WITHHOLDING_ID}
                      className={fieldVariants({
                        fill: 'card',
                        edge: fieldState.invalid ? 'invalid' : 'rest',
                        className: INPUT,
                      })}
                      placeholder={t.transaction.withholdingPlaceholder}
                      aria-invalid={fieldState.invalid || undefined}
                      aria-describedby={fieldState.invalid ? WITHHOLDING_ERROR_ID : undefined}
                      name={field.name}
                      ref={field.ref}
                      value={field.value ?? ''}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                    />
                    {fieldState.error && (
                      <span
                        id={WITHHOLDING_ERROR_ID}
                        className="animate-in text-small text-neg duration-200 fade-in slide-in-from-top-1"
                      >
                        {/* THERE IS NO "MISSING" ARM. `custom` is the BOUND rule and only the bound
                            rule: the schema's other custom refusal is a withholding on a type that takes
                            none, and the effect above clears the field before that type can reach here. */}
                        {fieldState.error.type === 'custom'
                          ? t.transaction.withholdingAboveAmount
                          : fieldState.error.type === UNREADABLE
                            ? t.transaction.withholdingUnreadable
                            : t.transaction.withholdingNotPositive}
                      </span>
                    )}
                  </>
                )}
              />
            </Reveal>
          </div>

          {/* THE NOTE IS ASKED ON ALL EIGHT TYPES, full width and last, because it is the
              only free text on the panel and the only field nobody has to fill.

              NO `maxLength`. A hard stop would make the refusal unreachable: a cap the
              field silently enforces teaches nothing about why the bound is what it is,
              where a sentence does.

              The cell owns the gap between its own three parts and the form owns the one
              between its rows; making these siblings of the FORM means a cell paying for a
              gap it never asked for. The label is outside the `Controller` and linked by
              `htmlFor`, like «Сума» above and for the same reason. */}
          <div className="flex min-w-0 flex-col gap-1">
            <label className="text-small text-muted" htmlFor={NOTE_ID}>
              {t.transaction.note}
            </label>
            <Controller
              control={form.control}
              name="note"
              render={({ field, fieldState }) => (
                <>
                  <input
                    id={NOTE_ID}
                    type="text"
                    className={fieldVariants({
                      fill: 'card',
                      edge: fieldState.invalid ? 'invalid' : 'rest',
                      className: INPUT,
                    })}
                    placeholder={t.transaction.notePlaceholder}
                    aria-invalid={fieldState.invalid || undefined}
                    aria-describedby={fieldState.invalid ? NOTE_ERROR_ID : undefined}
                    name={field.name}
                    ref={field.ref}
                    value={field.value ?? ''}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                  {fieldState.error && (
                    <span
                      id={NOTE_ERROR_ID}
                      className="animate-in text-small text-neg duration-200 fade-in slide-in-from-top-1"
                    >
                      {t.transaction.noteTooLong}
                    </span>
                  )}
                </>
              )}
            />
          </div>

          <Button
            type="submit"
            weight="bold"
            className="w-full"
            // `isSubmitting` covers the async window the latch also guards: the resolver runs before anything is pending.
            disabled={recordTransaction.isPending || form.formState.isSubmitting}
          >
            {t.transaction.submit}
          </Button>
          {/* `isNewAsset` GATES THE SUB-FORM'S HALF, or its errors could put this line on
              screen with nothing able to carry a highlight. The window is not one render
              frame: the reset keys off the PICKER, and `isNewAsset` also goes false when
              the TYPE stops targeting an asset, so with the picker still on the sentinel
              the errors persist unbounded. */}
          {(Object.keys(form.formState.errors).length > 0 ||
            (isNewAsset && Object.keys(assetForm.formState.errors).length > 0)) && (
            <p className="text-small text-neg">{t.transaction.invalid}</p>
          )}
        </form>
      </Card>

      {/* NO WIDTH CAP — THE TRACK IS THE BOUND: a cap opens a dead strip between the ledger and
          the form, and `transactions-layout.test.ts` pins its absence on this card's class string. */}
      {/* The pointer is read on the card, so its scrollbar is not "leaving", and on a move too,
          since a pointer resting here at mount fires no enter. */}
      <Card
        ref={ledgerRef}
        className="min-w-0 py-4 lg:col-start-1 lg:row-start-1"
        onPointerEnter={rows.enter}
        onPointerMove={rows.enter}
        onPointerLeave={rows.leave}
      >
        <Scroller
          radius={LEDGER_RADIUS}
          orientation={desktop ? 'both' : 'vertical'}
          className="max-h-[420px] transition-[max-height] duration-[260ms] ease-soft md:scroll-pt-9 lg:max-h-[max(200px,calc(100dvh-var(--ledger-top,197px)-80px))]"
        >
          {/* ONE LIST, TWO SHELLS, and `useIsDesktop` mounts one of them: a table under the band the
              other four wear from `md`, and below it two-line rows whose label wraps, never ends in an
              ellipsis. `md:scroll-pt-9` scrolls a ✕ focused under the 36 px band clear of it. */}
          {ledger.length === 0 ? (
            <span className="text-muted">{t.transaction.recentEmpty}</span>
          ) : desktop ? (
            <table className={`${TABLE} text-table`}>
              <thead className={THEAD}>
                <tr>
                  <th scope="col" className={TH}>
                    {t.transaction.type} · {t.transaction.asset}
                  </th>
                  {/* Beside the label, which takes what they leave: each shrinks to its widest cell. */}
                  <th scope="col" className={`${TH_NUM} w-px`}>
                    {t.transaction.quantity}
                  </th>
                  <th scope="col" className={`${TH_NUM} w-px`}>
                    {t.transaction.amount}
                  </th>
                  <th scope="col" className={`${TH_NUM} w-px`}>
                    {t.transaction.date}
                  </th>
                  <th scope="col" className={`${TH} w-px`}>
                    <span className="sr-only">{t.transaction.delete.aria}</span>
                  </th>
                </tr>
              </thead>
              {records}
            </table>
          ) : (
            // `w-0 min-w-full`: Radix wraps a viewport's children in a shrink-to-fit
            // `display:table` box, and a row that cannot wrap would widen it past the viewport,
            // where `vertical` clips the excess with no rail to say so.
            <div className="flex w-0 min-w-full flex-col text-table">{records}</div>
          )}
        </Scroller>
      </Card>
    </>
  );
}

/** The quote row's micro-chip, an `info` glyph and `ink` words, with no entrance of its own, so «Ні» brings it back as it
 *  was; fading out, it leaves the accessibility tree with its opacity. */
function AheadChip({
  state,
  date,
  // The caller owns the display: one of the chip's own would beat the wide chip's `hidden`.
  className = 'inline-flex',
}: {
  state: 'in' | 'out';
  date: string;
  className?: string;
}) {
  const t = useT();
  const f = useFormat();
  return (
    <span
      title={t.transaction.aheadTitle(f.date(date))}
      className={`items-center gap-[5px] text-label font-semibold whitespace-nowrap text-ink transition-[opacity,visibility] duration-220 ease-soft ${state === 'out' ? 'invisible opacity-0' : ''} ${className}`}
    >
      <CalendarClock size={12} strokeWidth={2.25} aria-hidden className="shrink-0 text-info" />
      {t.transaction.ahead}
    </span>
  );
}
