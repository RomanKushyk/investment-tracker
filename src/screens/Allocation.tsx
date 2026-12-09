import { ChartPie, Check, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { ScreenLegalLine } from '../app/LegalLine';
import { AllocationBar } from '../components/charts/AllocationBar';
import { Card } from '../components/ui/Card';
import { ColorDot } from '../components/ui/ColorDot';
import { EmptyState } from '../components/ui/EmptyState';
import { fieldVariants } from '../components/ui/field-variants';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { EditActions } from '../components/ui/EditActions';
import { useEditMode } from '../hooks/useEditMode';
import { toastWriteFailure, useSaveTargets, useView } from '../hooks/queries';
import { selectAllocation } from '../hooks/slices';
import { changedTargets, sumStatus, targetRowStates, targetsSum } from './allocation/targets';
import { useSettings } from '../state/settings';
import { Share } from '../components/ui/Share';
import { CashShortChip } from '../components/ui/CashShortChip';
import type { Asset, ColorKey } from '@quirenote/core/types';
import { allocationDeltaPp } from '@quirenote/core/derive';
import { severityOf } from '@quirenote/core/view/allocation';
import { bondAbbrev, shortLabel } from './daily-quotes/quotes';
import { useFormat } from '../hooks/useFormat';
import { useT } from '../i18n/useT';

const BAR_BG: Record<ColorKey, string> = {
  c1: 'bg-c1',
  c2: 'bg-c2',
  c3: 'bg-c3',
  c4: 'bg-c4',
  c5: 'bg-c5',
  c6: 'bg-c6',
  c7: 'bg-c7',
  c8: 'bg-c8',
};

function planLabel(asset: Asset): string {
  return asset.yieldType === 'fixed_coupon' ? bondAbbrev(asset) : asset.name;
}

export function Allocation() {
  const f = useFormat();
  const t = useT();
  const { allocation, assets } = useView(selectAllocation);

  const saveTargetsWrite = useSaveTargets();
  // Keyed by asset id and raw: `targetRowStates` owns the parsing.
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  // No free-cash figure lives on this screen, so `cashShort` heads the plan built on it.
  const { total, cashShort, usable, rows, plan } = allocation;
  const { actions, withinRange } = plan;

  // THE LANGUAGE, because the grammar is a language rule: under Ukrainian `17,500`
  // is 17.5, here and in the asset form beside it — one field, two doors, one answer.
  const targetLang = useSettings((state) => state.language);
  const targetRows = targetRowStates(assets, drafts, targetLang);
  const sum = targetsSum(targetRows);
  const status = sumStatus(sum);
  // Σ ≠ 100 warns and never blocks; an unparseable entry is the one thing that
  // does, because there is no number to write.
  const invalid = targetRows.some((r) => r.value === null);
  const pending = changedTargets(targetRows);
  const dirty = pending.length > 0 || invalid;
  // CANCEL IS LOCKED WHILE A SAVE IS IN FLIGHT: a save cannot be un-issued, so it
  // cannot be abandoned either — discarding mid-save persisted the values and then
  // congratulated the user on a page they had explicitly abandoned.
  const saving = saveTargetsWrite.isPending;
  const mode = useEditMode(dirty, saving);

  // EVERY CHANGED TARGET IN ONE REQUEST, which lands whole or not at all: a plan is never half
  // saved, and the save costs one of the route's two requests a second (*Cloud target*).
  function saveTargets() {
    saveTargetsWrite.mutate(pending, {
      onSuccess: () => {
        setDrafts({});
        mode.exit();
        toast.success(t.targets.savedToast);
      },
      // EDIT MODE STAYS OPEN and the drafts stay put.
      onError: (error) => toastWriteFailure(error, t.targets.saveFailed),
    });
  }

  // Leaving edit mode by any path drops the drafts — the stored targets are what
  // the read-only card must show the instant it comes back.
  const editing = mode.editing;
  if (!editing && Object.keys(drafts).length > 0) setDrafts({});

  /**
   * THE LIVE PREVIEW IS THE TARGET TICK, NOT A ShareBar. The brief specified
   * `ShareBar` widths; there is no `ShareBar` on this screen, and the card already
   * draws the thing the editor changes. So the TICK moves to the drafted target
   * while the FILL — the current share — never does: an entered target cannot
   * change what you own.
   */
  const shownTarget = (i: number) => (editing ? targetRows[i].effective : rows[i].target);

  return (
    <div>
      <ScreenHeader
        title={t.screen.allocation.title}
        subtitle={t.screen.allocation.subtitle}
        // No assets → nothing to edit, so no control at all rather than a disabled one.
        actions={
          assets.length === 0 ? undefined : (
            <EditActions
              mode={mode}
              variant="batch"
              onSave={saveTargets}
              // With nothing changed, Save ran an empty batch and reported success for zero
              // writes. A confirmation of nothing is worse than no confirmation.
              saveDisabled={invalid || saving || pending.length === 0}
              busy={saving}
            />
          )
        }
      />

      <div className="grid grid-cols-[340px_1fr] items-start gap-3.5 max-lg:grid-cols-1">
        <Card radius={24} className="flex flex-col p-[22px]">
          {/* No bar while no share can be taken, and "no snapshots yet" only when there is no
              total at all: assets offset by negative cash can sum to 0 without being empty. */}
          {usable ? (
            <>
              <div className="text-kpi">
                {t.analytics.allocation.centerTotal(Math.round(total / 1000))}
              </div>
              <div className="mb-3 text-label text-muted">
                {t.analytics.allocation.assetsPlusCash(assets.length)}
              </div>
              <AllocationBar
                // An asset no snapshot quotes has no share, and one worth 0 no width.
                parts={rows.flatMap(({ asset, share }) =>
                  share !== null && share > 0 ? [{ asset, share, label: f.pctPlain(share) }] : [],
                )}
              />
            </>
          ) : (
            total === 0 &&
            !cashShort && (
              <EmptyState message={t.analytics.empty.allocation} icon={ChartPie} height={220} />
            )
          )}
          <div data-allocation-legend className="mt-2.5 flex w-full flex-col gap-1.5 text-small">
            {rows.map(({ asset: a, share }) => (
              <div key={a.id} className="flex items-center gap-2">
                <ColorDot colorKey={a.colorKey} />
                <span className="min-w-0 flex-1 truncate">{a.name}</span>
                <span className="font-mono font-bold">
                  <Share pct={share} />
                </span>
              </div>
            ))}
          </div>
        </Card>

        <div className="flex flex-col gap-3.5">
          <Card radius={24} className="p-[22px]">
            <div className="mb-3.5 flex items-center gap-2.5 text-label-caps text-muted uppercase">
              {t.analytics.allocation.currentVsTarget}
              {editing && <span className="ml-auto">{t.targets.title}</span>}
            </div>
            {rows.length === 0 && (
              <EmptyState message={t.analytics.empty.targets} icon={ChartPie} height={104} />
            )}
            <div className="flex flex-col gap-3.5">
              {rows.map((r, i) => {
                const target = shownTarget(i);
                // AGAINST THE TARGET SHOWN, as the tick is: at rest the stored one, while editing
                // the draft, so the delta re-derives with every keystroke the field can read.
                const deltaPp = r.share === null ? null : allocationDeltaPp(r.share, target);
                const delta =
                  deltaPp !== null ? (
                    <strong className={severityOf(deltaPp) === 'off' ? 'text-neg' : 'text-pos'}>
                      {f.pp(deltaPp)}
                    </strong>
                  ) : (
                    // Absent on a usable total, the share is an unvalued position's; a short
                    // ledger's absent shares carry no delta at all.
                    usable && <span className="text-muted">—</span>
                  );
                const error = editing && targetRows[i].value === null;
                return (
                  <div key={r.asset.id}>
                    <div className="mb-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-table">
                      <span className="min-w-0 flex-[1_1_120px] truncate font-semibold">
                        {r.asset.name}
                      </span>
                      {editing ? (
                        // ONE READING THAT WRAPS WHOLE: below a row's width the name keeps its
                        // line and the share, the field, `%` and the delta move under it together.
                        <span className="ml-auto flex items-center gap-x-2.5 whitespace-nowrap">
                          <span className="font-mono text-muted">
                            <Share pct={r.share} />
                          </span>
                          <span className="text-muted">/</span>
                          <input
                            id={`target-${r.asset.id}`}
                            name={`target-${r.asset.id}`}
                            value={drafts[r.asset.id] ?? f.input(r.asset.targetPct)}
                            onChange={(e) =>
                              setDrafts((d) => ({ ...d, [r.asset.id]: e.target.value }))
                            }
                            inputMode="decimal"
                            aria-label={t.targets.fieldAria(r.asset.name)}
                            aria-invalid={error}
                            className={fieldVariants({
                              edge: error ? 'invalid' : 'rest',
                              className: 'w-[72px] px-2.5 text-right text-body',
                            })}
                          />
                          <span className="text-muted">%</span>
                          {delta && <span className="font-mono">{delta}</span>}
                        </span>
                      ) : (
                        <span className="ml-auto font-mono">
                          <Share pct={r.share} /> /{' '}
                          {f.pctPlain(target, Number.isInteger(target) ? 0 : 1)}
                          {delta && <> {delta}</>}
                        </span>
                      )}
                    </div>
                    {error && (
                      <div className="mb-1.5 animate-in text-right text-small text-neg duration-220 fade-in slide-in-from-top-1">
                        {t.targets.invalid}
                      </div>
                    )}
                    <div className="relative h-2.5 rounded-[3px] bg-hairline">
                      <div
                        className={`h-full rounded-[3px] transition-[width] duration-500 ease-soft ${BAR_BG[r.asset.colorKey]}`}
                        style={{ width: `${r.share ?? 0}%` }}
                      />
                      {/* The tick follows the DRAFT, the fill never does. */}
                      {/* Under 3 : 1 on some fills, recorded in index.css over the slots. */}
                      <div
                        className="absolute -top-[3px] h-4 w-0.5 bg-ink transition-[left] duration-500 ease-soft"
                        style={{ left: `${target}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {editing && (
              <div className="mt-3.5">
                <span
                  key={sum}
                  className="inline-flex animate-in items-center gap-[5px] text-label font-semibold text-ink duration-150 zoom-in-95 fade-in"
                >
                  {status === 'ok' ? (
                    <Check
                      size={14}
                      strokeWidth={2.25}
                      aria-hidden
                      className="shrink-0 text-muted"
                    />
                  ) : (
                    <TriangleAlert
                      size={14}
                      strokeWidth={2.25}
                      aria-hidden
                      className="shrink-0 text-warn"
                    />
                  )}
                  {status === 'ok'
                    ? t.targets.sumOk(f.pctPlain(sum, Number.isInteger(sum) ? 0 : 1))
                    : t.targets.sumOff(f.pctPlain(sum, Number.isInteger(sum) ? 0 : 1))}
                </span>
              </div>
            )}
          </Card>

          <Card radius={24} className="px-[23px] py-[21px]">
            <div className="mb-2 text-label-caps text-muted uppercase">
              {t.analytics.allocation.rebalancePlan}
            </div>
            {cashShort && <CashShortChip className="mb-2" />}
            {/* Only with no asset: assets with no quote yet also plan nothing, and the line
                would then be untrue — the mix card says why there. */}
            {!cashShort && rows.length === 0 && (
              <EmptyState message={t.analytics.empty.plan} icon={ChartPie} height={104} />
            )}
            <div className="flex flex-col gap-2 text-body">
              {actions.map((a, i) => (
                <div key={a.asset.id} className="flex justify-between gap-2.5">
                  <span>
                    {i + 1} ·{' '}
                    {a.kind === 'buy' ? t.analytics.allocation.buy : t.analytics.allocation.trim}{' '}
                    {planLabel(a.asset)}
                  </span>
                  <strong className="font-mono whitespace-nowrap">
                    {a.kind === 'buy' ? '+' : '−'}
                    {f.moneyWhole(a.amount)}
                  </strong>
                </div>
              ))}
              {withinRange.length > 0 && (
                <div className="flex justify-between gap-2.5 text-muted">
                  <span>{withinRange.map((a) => shortLabel(a)).join(' & ')}</span>
                  <span>{t.analytics.allocation.withinRange}</span>
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>
      <ScreenLegalLine />
    </div>
  );
}
