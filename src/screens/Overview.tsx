import { ChartLine, ChartPie, CircleDollarSign, Table } from 'lucide-react';
import { Link } from 'react-router';

import { ScreenLegalLine } from '../app/LegalLine';
import { buttonVariants } from '../components/ui/button-variants';
import { Card } from '../components/ui/Card';
import { ColorDot } from '../components/ui/ColorDot';
import { EmptyState } from '../components/ui/EmptyState';
import { Amount } from '../components/ui/Amount';
import { KpiCard } from '../components/ui/KpiCard';
import { KpiTileGrid } from '../components/ui/KpiTileGrid';
import { ReminderStrip } from '../components/ui/ReminderStrip';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { Section } from '../components/ui/Section';
import { RateLine } from '../components/RateLine';
import { usePeriodWindow } from '../hooks/usePeriodWindow';
import { ShareBar } from '../components/ui/ShareBar';
import { Share } from '../components/ui/Share';
import { CashShortChip } from '../components/ui/CashShortChip';
import { useView } from '../hooks/queries';
import { overviewOf } from '../hooks/slices';
import { AssetLine } from '../components/charts/AssetLine';
import { CapitalArea } from '../components/charts/CapitalArea';
import { useFxRate } from '../hooks/useFxRate';
import { useTweenedNumber } from '../hooks/useTweenedNumber';
import { toUsd } from '@quirenote/core/money';
import { useSettings } from '../state/settings';
import { bondAbbrev, shortLabel } from './daily-quotes/quotes';
import { useFormat } from '../hooks/useFormat';
import { useT } from '../i18n/useT';
import { Scroller } from '../components/ui/Scroller';
import { FirstLook } from './overview/FirstLook';

/** The paint of a figure. A «—» is muted: it has no sign or direction for a colour to name. */
const paint = (n: number, tone = '') => (Number.isFinite(n) ? tone : 'text-muted');

export function Overview() {
  const f = useFormat();
  const t = useT();
  // NARROWED: `useSettings()` with no selector re-renders this screen on ANY store
  // change — the currency toggle and every unrelated field.
  const currency = useSettings((s) => s.currency);
  const rate = useFxRate();
  const usd = currency === 'USD';

  const { period, control } = usePeriodWindow();
  // The view's day moves on at midnight with the view: the next payouts and the subtitle follow,
  // and a payout dated before today is not next. The hero's area follows the period; the rows'
  // lines run from first purchase.
  const { overview: view, today, area, lines } = useView(overviewOf[period]);
  const { total, cash, cashShort, deposited, reinvested, net, totalReturn, income, incomeNet } =
    view;
  const win = view.window;
  // A window with no baseline has no figure: a non-finite one renders «—» in `muted` (`paint`).
  const netUah = net.uah ?? NaN;
  const totalReturnUah = totalReturn.uah ?? NaN;
  // Only these headline cards convert; tables and every other card stay ₴.
  const capitalUsd = toUsd(total, rate);
  const tweenedCapital = useTweenedNumber(usd ? capitalUsd : total);
  // The hero shows the portfolio in both currencies: the headline, and the other one on its rate line.
  const capital = usd
    ? { value: f.moneyParts(tweenedCapital, 'USD'), other: f.money(total) }
    : { value: f.moneyParts(tweenedCapital), other: f.money(capitalUsd, 'USD') };

  // Each tile's figure is drawn tweened, and its final value sizes the tiles (`KpiTileGrid`).
  const signedParts = (n: number) => (usd ? f.signedMoneyParts(n, 'USD') : f.signedMoneyParts(n));
  const depositParts = (n: number) => (usd ? f.moneyParts(n, 'USD') : f.moneyWholeParts(n));
  const cashParts = (n: number) => (usd ? f.moneyParts(n, 'USD') : f.moneyParts(n));

  const netTarget = usd ? toUsd(netUah, rate) : netUah;
  const tweenedNet = useTweenedNumber(netTarget);
  const netValue = signedParts(tweenedNet);
  const netPaint = paint(tweenedNet, netUah < 0 ? 'text-neg' : 'text-pos');

  const totalReturnTarget = usd ? toUsd(totalReturnUah, rate) : totalReturnUah;
  const tweenedTotalReturn = useTweenedNumber(totalReturnTarget);
  const totalReturnValue = signedParts(tweenedTotalReturn);

  const depositedUsd = toUsd(deposited, rate);
  const reinvestedUsd = toUsd(reinvested, rate);
  const depositedTarget = usd ? depositedUsd : deposited;
  const tweenedDeposited = useTweenedNumber(depositedTarget);
  const deposit = usd
    ? {
        value: depositParts(tweenedDeposited),
        // `+ — reinvested` would read as a sum.
        sub: Number.isFinite(reinvestedUsd)
          ? t.analytics.prose.plusReinvested(f.money(reinvestedUsd, 'USD'))
          : '—',
      }
    : {
        value: depositParts(tweenedDeposited),
        sub: t.analytics.prose.plusReinvested(f.money(reinvested)),
      };

  const cashTarget = usd ? toUsd(cash, rate) : cash;
  const tweenedCash = useTweenedNumber(cashTarget);
  const cashValue = cashParts(tweenedCash);
  const finalFigures = [
    signedParts(netTarget),
    signedParts(totalReturnTarget),
    depositParts(depositedTarget),
    cashParts(cashTarget),
  ];

  const shareSegments = view.rows.map((r) => ({
    colorKey: r.asset.colorKey,
    // A bar has no «—»: an absent share draws no segment.
    pct: r.share ?? 0,
  }));

  const { underweight, nextPayouts: payoutRows } = view;

  return (
    <div>
      {/* The strip renders nothing when no reminder fires, so the screen keeps its layout. */}
      <ReminderStrip place="overview" />
      <ScreenHeader
        title={t.screen.overview.title}
        subtitle={t.screen.overview.subtitle(f.date(today))}
        actions={control}
      />

      {/* Every asset is a row, bought or not, so the card goes with the first one. */}
      {view.rows.length === 0 && <FirstLook />}

      {/* The hero (shell.md § Page): the capital, the period's change on its row, the rate line
        under that row (H3), and the capital's area over the window, across the card. */}
      <Card data-hero radius={24} className="mb-7 flex flex-col overflow-hidden">
        <div className="px-[23px] pt-[21px] pb-3">
          <div className="text-label-figure text-muted">{t.analytics.overview.totalCapital}</div>
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <div
              // Mounted only once the view has answered, so an entry for this is never the loading
              // state's. The screen's entry is part of what it reads unless collapsed (*Measurement*).
              // React's types lack the attribute, so it is spread in.
              {...{ elementtiming: 'figures' }}
              className={`font-display text-display-capital max-md:text-display-capital-sm ${paint(tweenedCapital)}`}
            >
              <Amount parts={capital.value} />
            </div>
            {win && (
              <div className="text-body">
                {net.pct === null ? (
                  <>
                    <span className="font-bold text-muted">—</span>{' '}
                    <span className="text-muted">{t.period.noComparison}</span>
                  </>
                ) : (
                  <>
                    {/* The % needs no rate and keeps its sign's paint; only an amount's «—» is muted. */}
                    <span
                      className={`font-bold whitespace-nowrap ${netUah < 0 ? 'text-neg' : 'text-pos'}`}
                    >
                      <span className={paint(tweenedNet)}>
                        {usd ? f.signedMoney(tweenedNet, 'USD') : f.signedMoney(tweenedNet)}
                      </span>{' '}
                      · {f.pct(net.pct)}
                    </span>{' '}
                    <span className="text-muted">{t.analytics.prose.since(f.date(win.from))}</span>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="mt-1 text-small text-muted">
            <span>{capital.other}</span> · <RateLine inline />
          </div>
        </div>
        {/* A picture of the figures above, so hidden from assistive technology. One px clear of
          the sides and the floor: the glass edge is an inset shadow, painted under children. */}
        <div data-hero-area aria-hidden="true" className="mx-px mb-px h-[110px]">
          <CapitalArea data={area} />
        </div>
      </Card>

      <Section icon={ChartLine} title={t.analytics.overview.figures} className="mb-7">
        {/* Two across below xl, where four would squeeze the figures; four from there. A figure
          that will not fit steps the four down a role, then drops columns (wave 31). */}
        <KpiTileGrid figures={finalFigures}>
          <KpiCard
            variant="tile"
            label={t.analytics.overview.capitalGain}
            value={<Amount parts={netValue} />}
            valueClassName={`whitespace-nowrap ${netPaint}`}
            // A card measured ACROSS the window points at its LEFT end, which is the end that
            // moves on every press. `sinceDate` already names that end exactly, so it is fed
            // `win.from` and no copy is invented.
            sub={
              win
                ? net.pct === null
                  ? t.period.noComparison
                  : t.analytics.prose.sinceDate(f.pct(net.pct), f.dateShort(win.from))
                : undefined
            }
            subClassName={
              net.pct === null
                ? 'text-muted'
                : `font-semibold ${net.pct < 0 ? 'text-neg' : 'text-pos'}`
            }
          />
          <KpiCard
            variant="tile"
            label={t.analytics.overview.totalReturnNet}
            value={<Amount parts={totalReturnValue} />}
            valueClassName={`whitespace-nowrap ${paint(tweenedTotalReturn, totalReturnUah < 0 ? 'text-neg' : 'text-pos')}`}
            sub={
              <>
                {totalReturn.uah === null
                  ? t.period.noComparison
                  : totalReturn.roi === null
                    ? '—'
                    : t.analytics.prose.onNetDeposits(f.pct(totalReturn.roi))}
                {/* The cards that MOVE point at the window's left end. This one carries its
                  denominator name already, so the date joins it rather than replacing it. */}
                {totalReturn.roi !== null && win !== undefined && ` · ${f.dateShort(win.from)}`}
                {/* THE PORTFOLIO XIRR LANDS HERE, and the argument is about BOUNDARIES: this
                  card is the one figure already measured at the portfolio's edge, and
                  `portfolioXirr` is defined entirely there too. Every column on `/yield` is
                  measured at the ASSET boundary, so this number has no honest cell in that
                  table — under the XIRR column it reads as the assets' total, and in a Total
                  row of dashes it reads as a table that broke. */}
                {view.portfolioXirr !== null && (
                  <div className="mt-1 text-small font-normal text-muted">
                    {view.xirrExtrapolated
                      ? t.period.portfolioXirrAnn(f.pct(view.portfolioXirr))
                      : t.period.portfolioXirr(f.pct(view.portfolioXirr))}
                  </div>
                )}
              </>
            }
            subClassName={
              totalReturn.roi === null
                ? 'text-muted'
                : `font-semibold ${totalReturn.roi < 0 ? 'text-neg' : 'text-pos'}`
            }
          />
          <KpiCard
            variant="tile"
            label={t.analytics.overview.depositedReinvested}
            value={<Amount parts={deposit.value} />}
            valueClassName={paint(tweenedDeposited)}
            sub={deposit.sub}
          />
          <KpiCard
            variant="tile"
            label={t.analytics.overview.freeCash}
            value={<Amount parts={cashValue} />}
            valueClassName={paint(tweenedCash)}
            sub={
              <>
                {view.cashShare === null ? (
                  <Share pct={null} />
                ) : (
                  t.analytics.prose.ofAccount(f.pctPlain(view.cashShare, 2))
                )}
                {cashShort && (
                  <div className="mt-2">
                    <CashShortChip />
                  </div>
                )}
              </>
            }
          />
        </KpiTileGrid>
      </Section>

      {/* Stacked below lg, the two sections part by the section gap, not the cards'. */}
      <div className="grid grid-cols-[1.6fr_1fr] items-start gap-x-3.5 gap-y-7 max-lg:grid-cols-1">
        <Section icon={Table} title={t.analytics.overview.assets}>
          {/* A container, so the rows fold and show their lines by the card's width, not the
            viewport's. */}
          <Card radius={24} className="@container p-[22px]">
            {view.rows.length === 0 ? (
              <EmptyState message={t.assets.empty} icon={Table} height={130} />
            ) : (
              <>
                {/* The rows fold to two lines wherever the card cannot hold one, so they fit it; the
                  Scroller stays for a name or figure wider than the card, and the divider, the
                  totals and the ShareBar stay put. */}
                <Scroller orientation="horizontal">
                  <div className="flex flex-col gap-3">
                    {view.rows.map(({ asset: a, value, share, yield: yield_ }) => {
                      return (
                        // THE ROW FOLDS BELOW md AND IN A CARD UNDER 496, and drops its fixed value
                        // columns rather than a field: they align the figures where a card holds one
                        // line, and push a rail under the list where it does not.
                        <div
                          key={a.id}
                          className="flex min-w-fit items-center gap-3.5 max-md:min-w-0 max-md:flex-wrap max-md:gap-x-2 max-md:gap-y-1 @max-[496px]:min-w-0 @max-[496px]:flex-wrap @max-[496px]:gap-x-2 @max-[496px]:gap-y-1"
                        >
                          <ColorDot colorKey={a.colorKey} />
                          {/* `basis-[calc(100%-82px)]` is the dot, the line and the row's two gaps: it
                            fills line 1 exactly, which is what makes the three figures wrap together. */}
                          <span className="min-w-0 flex-1 truncate text-body font-semibold max-md:basis-[calc(100%-82px)] @max-[496px]:basis-[calc(100%-82px)]">
                            {a.name}
                          </span>
                          <span className="font-mono text-small whitespace-nowrap text-muted max-md:order-1 @max-[496px]:order-1">
                            {t.asset.yieldShort[a.yieldType]} · <Share pct={share} />
                          </span>
                          {/* The value line (H3): a picture of the figures beside it, so hidden from
                            assistive technology. A folded row ends line 1 with it, beside the name; a
                            one-line row shows it only from the card's 600, dropped first like a
                            low-priority column. */}
                          <span
                            data-asset-line={a.id}
                            aria-hidden="true"
                            className="hidden h-[22px] w-24 flex-none max-md:block max-md:h-5 max-md:w-14 @max-[496px]:block @max-[496px]:h-5 @max-[496px]:w-14 @min-[600px]:block"
                          >
                            <AssetLine data={lines[a.id]} dataKey={a.id} colorKey={a.colorKey} />
                          </span>
                          <strong className="w-[110px] text-right font-mono text-body whitespace-nowrap max-md:order-1 max-md:ml-auto max-md:w-auto @max-[496px]:order-1 @max-[496px]:ml-auto @max-[496px]:w-auto">
                            {value === undefined ? '—' : f.money(value)}
                          </strong>
                          <span
                            className={`w-[60px] text-right font-mono text-small font-bold whitespace-nowrap max-md:order-1 max-md:w-auto @max-[496px]:order-1 @max-[496px]:w-auto ${yield_ === undefined ? 'text-muted' : yield_ < 0 ? 'text-neg' : 'text-pos'}`}
                          >
                            {yield_ === undefined ? '—' : f.pct(yield_)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </Scroller>
                <div className="my-4 h-px bg-hairline" />
                <ShareBar segments={shareSegments} />
              </>
            )}
          </Card>
        </Section>

        <Section icon={CircleDollarSign} title={t.analytics.overview.payouts}>
          <div className="flex flex-col gap-3.5">
            <Card radius={24} className="px-[22px] py-5">
              <div className="mb-1.5 text-label-caps text-muted uppercase">
                {t.analytics.overview.nextPayouts}
              </div>
              <div className="flex flex-col gap-2 text-body">
                {payoutRows.length === 0 && (
                  <EmptyState
                    message={t.analytics.noUpcoming}
                    icon={CircleDollarSign}
                    height={72}
                  />
                )}
                {payoutRows.map((r) => (
                  <div key={r.assetId} className="flex justify-between gap-2">
                    <span>
                      {r.kind === 'coupon'
                        ? t.analytics.prose.couponOf(r.assetRef)
                        : t.analytics.prose.dividendOf(r.assetRef)}
                    </span>
                    <strong className="font-mono whitespace-nowrap">
                      {r.approx ? '~' : ''}
                      {f.moneyWhole(r.amount)} · {f.dateShort(r.date)}
                    </strong>
                  </div>
                ))}
              </div>
            </Card>

            <KpiCard
              label={t.analytics.overview.incomeReceived}
              value={<Amount parts={f.moneyParts(income.total)} />}
              valueSize="income"
              sub={
                <>
                  {t.analytics.prose.dividendsCouponsSplit(
                    f.money(income.dividends),
                    f.money(income.coupons),
                  )}
                  {/* The two categories printed above come from the GROSS figure while only the
                    NET total is read here, so the split and the total are deliberately on
                    different bases. */}
                  <div>{t.analytics.prose.netOfTax(f.money(incomeNet.total))}</div>
                </>
              }
            />

            <Card radius={24} className="px-5 pt-5 pb-2">
              <div className="mb-1.5 text-label-caps text-muted uppercase">
                {t.analytics.overview.rebalanceHint}
              </div>
              {/* A short ledger proposes nothing and says why; no total at all is the empty state. */}
              {!view.usable ? (
                cashShort ? (
                  <CashShortChip />
                ) : (
                  total === 0 && (
                    <EmptyState message={t.analytics.empty.rebalance} icon={ChartPie} height={44} />
                  )
                )
              ) : underweight ? (
                <p className="text-body">
                  {underweight.asset.yieldType === 'fixed_coupon'
                    ? bondAbbrev(underweight.asset)
                    : shortLabel(underweight.asset)}{' '}
                  {t.analytics.prose.rebalanceIs}{' '}
                  <strong className="text-neg">{f.pp(underweight.deltaPp, '%')}</strong>{' '}
                  {t.analytics.prose.underTarget(f.pctPlain(underweight.asset.targetPct, 0))}{' '}
                  <strong>{f.money(underweight.topUp)}</strong>.
                </p>
              ) : (
                <p className="text-body">{t.analytics.overview.onTarget}</p>
              )}
              {/* The B4 ghost link in a hairline-topped footer (loading-and-compositions.md). */}
              <div className="mt-3 border-t border-hairline pt-1">
                <Link
                  to="/allocation"
                  className={buttonVariants({ variant: 'ghost', inset: 'flushLeft' })}
                >
                  {t.analytics.overview.openAllocation}
                </Link>
              </div>
            </Card>
          </div>
        </Section>
      </div>
      <ScreenLegalLine />
    </div>
  );
}
