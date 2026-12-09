import { Plus } from 'lucide-react';

import { ScreenLegalLine } from '../app/LegalLine';
import { AssetAvatar } from '../components/ui/AssetAvatar';
import { Button } from '../components/ui/Button';
import { EditActions } from '../components/ui/EditActions';
import { useEditMode } from '../hooks/useEditMode';
import { AssetDialogs } from './portfolio/AssetDialogs';
import { useAssetDialogs } from './portfolio/useAssetDialogs';
import { Card } from '../components/ui/Card';
import { ColorDot } from '../components/ui/ColorDot';
import { EmptyState } from '../components/ui/EmptyState';
import { KpiCard } from '../components/ui/KpiCard';
import { Fact, RecordCard, RecordList } from '../components/ui/RecordCard';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { Tag } from '../components/ui/Tag';
import { Share } from '../components/ui/Share';
import { CashShortChip } from '../components/ui/CashShortChip';
import { useView } from '../hooks/queries';
import { selectPortfolio } from '../hooks/slices';
import type { Asset } from '@quirenote/core/types';
import { bondAbbrev } from './daily-quotes/quotes';
import { useFormat } from '../hooks/useFormat';
import { useT } from '../i18n/useT';
import { TableBox } from '../components/ui/TableBox';
import { TABLE, TD, TH, THEAD, TH_NUM, TR } from '../components/ui/table-anatomy';
import { useIsDesktop } from '../hooks/useIsDesktop';

function highlightLabel(asset: Asset): string {
  return asset.yieldType === 'fixed_coupon' ? bondAbbrev(asset) : asset.name;
}

// The total keeps its 2 px rule above it (tables.md § Signed, Rows), straight to both ends: the
// row's rounded end cells would bend it down into their corners.
const TOTAL = 'border-t-2 border-panel-border rounded-none!';

function signClass(v: number): string {
  return v < 0 ? 'text-neg' : 'text-pos';
}

// An asset with no quote has no gain, in ₴ or in %: «—», muted, as `/yield` renders it.
function gainClass(v: number | undefined): string {
  return v === undefined ? 'text-muted' : signClass(v);
}

export function Portfolio() {
  const f = useFormat();
  const t = useT();
  const desktop = useIsDesktop();
  const { portfolio, assets } = useView(selectPortfolio);

  // One shape for both forms, so the table and the cards read the same numbers
  // from the same place rather than each doing the arithmetic again.
  const { rows, totals, cash, cashShort, best, bestWeeks, worst, engine } = portfolio;

  // THE PER-ENTITY VARIANT: `Done` alone, no Save and no Cancel, because create /
  // edit / delete each commit through their own dialog. A Save would have nothing
  // to do and a Cancel could not undo the deletion behind it.
  const mode = useEditMode();
  const assetDialogs = useAssetDialogs(assets);
  const editing = mode.editing;

  // The labels stay short on screen; the ACCESSIBLE name carries the asset,
  // because identical action pairs give a screen reader nothing to tell them apart
  // on a control where one choice is destructive.
  const rowActions = (asset: Asset) => (
    <>
      <Button
        variant="outline"
        size="sm"
        aria-label={t.assets.editAria(asset.name)}
        data-asset-edit={asset.id}
        onClick={() => assetDialogs.openEdit(asset)}
      >
        {t.assets.edit}
      </Button>
      <Button
        variant="outlineDanger"
        size="sm"
        aria-label={t.assets.deleteAria(asset.name)}
        onClick={() => assetDialogs.openDelete(asset)}
      >
        {t.assets.delete}
      </Button>
    </>
  );

  return (
    <div>
      <ScreenHeader
        title={t.screen.portfolio.title}
        subtitle={t.screen.portfolio.subtitle}
        // The control stays on an EMPTY portfolio, unlike /allocation's: there is
        // nothing to edit, but adding an asset is exactly what an empty portfolio needs.
        actions={<EditActions mode={mode} variant="entity" />}
      />

      {/* ONE MECHANISM FOR ONE DECISION: `max-md:hidden` + `md:hidden` still built the
          min-width table on a phone, mounted a `ScrollArea` for it and ran the row
          derivation twice. `useIsDesktop` mounts one branch and only one. */}
      {/* The screen that owns the assets owns the empty sentence: deleting Settings'
          Portfolio card left an empty portfolio showing a table of zeros with nothing
          telling anyone what to do. */}
      {assets.length === 0 ? (
        <div className="mb-3.5 text-body text-muted">{t.assets.empty}</div>
      ) : desktop ? (
        <Card radius={24} className="mb-3.5 animate-in px-[22px] py-2.5 duration-300 fade-in">
          {/* The table scrolls in a box of its own, so its header can stick (*Scrolling*). Card
              sets no overflow: a rounded card clipping its own content is where the square
              platform track came from. */}
          <TableBox>
            <table className={`${TABLE} text-table`}>
              <thead className={THEAD}>
                <tr>
                  <th scope="col" className={TH}>
                    {t.analytics.asset}
                  </th>
                  <th scope="col" className={TH}>
                    {t.analytics.yieldType}
                  </th>
                  <th scope="col" className={TH_NUM}>
                    {t.analytics.invested}
                  </th>
                  <th scope="col" className={TH_NUM}>
                    {t.analytics.ofItReinvested}
                  </th>
                  <th scope="col" className={TH_NUM}>
                    {t.analytics.valueNow}
                  </th>
                  <th scope="col" className={TH_NUM}>
                    {t.analytics.capitalGainUah}
                  </th>
                  <th scope="col" className={TH_NUM}>
                    {t.analytics.capitalGainPct}
                  </th>
                  <th scope="col" className={TH_NUM}>
                    {t.analytics.share}
                  </th>
                  {/* The ninth column exists only in edit mode: an always-present empty column
                      would widen the table's min-width for a control that is not there. */}
                  {editing && (
                    <th scope="col" className={TH}>
                      <span className="sr-only">{t.assets.actionsHeader}</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.asset.id} className={TR}>
                    {/* `th scope="row"` so the action buttons are announced against the asset. */}
                    <th scope="row" className={`${TD} text-left font-semibold`}>
                      <span className="flex items-center gap-2">
                        <ColorDot colorKey={r.asset.colorKey} />
                        {r.asset.name}
                      </span>
                    </th>
                    <td className={TD}>
                      <Tag variant="neutral">{t.asset.yieldShort[r.asset.yieldType]}</Tag>
                    </td>
                    <td className={`${TD} text-right`}>{f.num(r.invested)}</td>
                    <td className={`${TD} text-right`}>
                      {r.reinvested > 0 ? f.num(r.reinvested) : '—'}
                    </td>
                    <td className={`${TD} text-right`}>
                      {r.value === undefined ? '—' : f.num(r.value)}
                    </td>
                    <td className={`${TD} text-right font-bold ${gainClass(r.pnl)}`}>
                      {r.pnl === undefined ? '—' : f.signedNum(r.pnl)}
                    </td>
                    <td className={`${TD} text-right font-bold ${gainClass(r.pnlPct)}`}>
                      {r.pnlPct === undefined ? '—' : f.pct(r.pnlPct)}
                    </td>
                    <td className={`${TD} text-right`}>
                      <Share pct={r.share} />
                    </td>
                    {editing && (
                      <td className={TD}>
                        <div className="flex animate-in items-center justify-end gap-2.5 duration-300 fade-in slide-in-from-bottom-1">
                          {rowActions(r.asset)}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {/* A sum, not a record: no zebra and no veil. The rule sits on the cells, since a
                    row draws no border in the separate model. */}
                <tr data-total>
                  <td className={`${TD} ${TOTAL} font-bold`}>
                    {t.analytics.prose.totalPlusCash(f.money(cash))}
                  </td>
                  <td className={`${TD} ${TOTAL}`}></td>
                  <td className={`${TD} ${TOTAL} text-right font-bold`}>
                    {f.num(totals.invested)}
                  </td>
                  <td className={`${TD} ${TOTAL} text-right font-bold`}>
                    {f.num(totals.reinvested)}
                  </td>
                  <td className={`${TD} ${TOTAL} text-right font-bold`}>{f.num(totals.value)}</td>
                  <td
                    className={`${TD} ${TOTAL} text-right font-bold ${signClass(totals.net.uah)}`}
                  >
                    {f.signedNum(totals.net.uah)}
                  </td>
                  <td
                    className={`${TD} ${TOTAL} text-right font-bold ${signClass(totals.net.pct)}`}
                  >
                    {f.pct(totals.net.pct)}
                  </td>
                  <td className={`${TD} ${TOTAL} text-right font-bold`}>
                    <Share pct={totals.share} fractionDigits={0} />
                  </td>
                  {/* The Total row gets no actions — a sum is not an entity. */}
                  {editing && <td className={`${TD} ${TOTAL}`} />}
                </tr>
              </tbody>
            </table>
          </TableBox>
          {/* Under the "Total + cash" line it explains; the chip does not fit the cell. */}
          {cashShort && <CashShortChip className="mt-2.5" />}
          <div className="mt-2.5 text-small text-muted">{t.analytics.prose.capitalGainNote}</div>
        </Card>
      ) : (
        <div className="mb-3.5 flex flex-col gap-2.5">
          <RecordList>
            {rows.map((r, i) => (
              <RecordCard
                key={r.asset.id}
                index={i}
                avatar={<AssetAvatar code={r.asset.code} colorKey={r.asset.colorKey} />}
                title={r.asset.name}
                tag={<Tag variant="neutral">{t.asset.yieldShort[r.asset.yieldType]}</Tag>}
                // A FOOTER BAND, not the header row, which two buttons would overflow at 360.
                // The band is ALREADY `flex flex-wrap`, so the actions
                // go in bare — a nested flex box makes the pair one unwrappable item and
                // cancels the wrap the band exists to provide.
                footer={editing ? rowActions(r.asset) : undefined}
              >
                <Fact label={t.analytics.invested}>{f.num(r.invested)}</Fact>
                <Fact label={t.analytics.ofItReinvested}>
                  {r.reinvested > 0 ? f.num(r.reinvested) : '—'}
                </Fact>
                <Fact label={t.analytics.valueNow}>
                  {r.value === undefined ? '—' : f.num(r.value)}
                </Fact>
                <Fact label={t.analytics.share}>
                  <Share pct={r.share} />
                </Fact>
                <Fact label={t.analytics.capitalGainUah}>
                  <span className={gainClass(r.pnl)}>
                    {r.pnl === undefined ? '—' : f.signedNum(r.pnl)}
                  </span>
                </Fact>
                <Fact label={t.analytics.capitalGainPct}>
                  <span className={gainClass(r.pnlPct)}>
                    {r.pnlPct === undefined ? '—' : f.pct(r.pnlPct)}
                  </span>
                </Fact>
              </RecordCard>
            ))}
            <RecordCard
              index={rows.length}
              title={t.analytics.prose.totalPlusCash(f.money(cash))}
              ruled
              footer={cashShort ? <CashShortChip /> : undefined}
            >
              <Fact label={t.analytics.invested}>{f.num(totals.invested)}</Fact>
              <Fact label={t.analytics.ofItReinvested}>{f.num(totals.reinvested)}</Fact>
              <Fact label={t.analytics.valueNow}>{f.num(totals.value)}</Fact>
              <Fact label={t.analytics.share}>
                <Share pct={totals.share} fractionDigits={0} />
              </Fact>
              <Fact label={t.analytics.capitalGainUah}>
                <span className={signClass(totals.net.uah)}>{f.signedNum(totals.net.uah)}</span>
              </Fact>
              <Fact label={t.analytics.capitalGainPct}>
                <span className={signClass(totals.net.pct)}>{f.pct(totals.net.pct)}</span>
              </Fact>
            </RecordCard>
          </RecordList>
          <div className="px-1 text-small text-muted">{t.analytics.prose.capitalGainNote}</div>
        </div>
      )}

      {/* ONE render site, reached by both shells because it sits after the branch —
          and it is why the header keeps its control on an empty portfolio. */}
      {editing && (
        <div className="mb-3.5 animate-in duration-300 fade-in slide-in-from-bottom-1">
          <Button variant="outline" data-asset-add onClick={assetDialogs.openCreate}>
            <Plus size={13} strokeWidth={2.75} />
            {t.assets.add}
          </Button>
        </div>
      )}

      <div className="grid grid-cols-3 gap-3.5 max-md:grid-cols-1">
        {best ? (
          <KpiCard
            valueSize="sm"
            label={t.analytics.portfolio.bestPerformer}
            value={highlightLabel(best.asset)}
            sub={
              bestWeeks !== undefined ? (
                <span className="font-bold text-pos">
                  {t.analytics.prose.inWeeks(f.pct(best.yield), bestWeeks)}
                </span>
              ) : undefined
            }
          />
        ) : (
          <Card radius={24} className="px-[22px] py-5">
            <div className="mb-1 text-label-caps text-muted uppercase">
              {t.analytics.portfolio.bestPerformer}
            </div>
            <EmptyState message={t.analytics.portfolio.noQuotes} height={40} />
          </Card>
        )}
        {worst ? (
          <KpiCard
            valueSize="sm"
            label={t.analytics.portfolio.laggard}
            value={highlightLabel(worst.asset)}
            sub={t.analytics.prose.watchVsExpected(
              f.pct(worst.yield),
              f.pctPlain(worst.asset.expectedPct),
            )}
          />
        ) : (
          <Card radius={24} className="px-[22px] py-5">
            <div className="mb-1 text-label-caps text-muted uppercase">
              {t.analytics.portfolio.laggard}
            </div>
            <EmptyState message={t.analytics.portfolio.noQuotes} height={40} />
          </Card>
        )}
        <KpiCard
          valueSize="sm"
          label={t.analytics.portfolio.incomeEngine}
          value={engine ? highlightLabel(engine.asset) : '—'}
          sub={
            engine
              ? (() => {
                  const kind =
                    engine.kind === 'dividends'
                      ? t.analytics.portfolio.dividendsWord
                      : t.analytics.portfolio.couponsWord;
                  const reinvestedNote = engine.autoReinvested
                    ? t.analytics.portfolio.autoReinvested
                    : '';
                  return `${f.moneyWhole(engine.amount)} ${kind}${reinvestedNote}`;
                })()
              : undefined
          }
          subClassName="text-ink"
        />
      </div>
      <AssetDialogs ctl={assetDialogs} />
      <ScreenLegalLine />
    </div>
  );
}
