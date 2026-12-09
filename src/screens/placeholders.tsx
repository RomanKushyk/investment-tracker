// What each screen holds before its read answers (brief #406). Every box whose size is known keeps
// its place: the static words stay, every figure reads «—», a list is three rows, a chart is one
// block at its height, a form keeps its title and holds its fields. What exists only with the data
// holds no box (the reminder strip, the coupon-due card, a row past the third), and nothing here
// can be acted on.
import { ChartLine, CircleDollarSign, Table } from 'lucide-react';
import {
  Block,
  Bar,
  Dash,
  PlaceholderScreen,
  Row,
  Rows,
  Slot,
} from '../components/loading/Placeholder';
import { YieldGridBlocks } from '../components/charts/YieldGrid';
import { Card } from '../components/ui/Card';
import { KpiCard } from '../components/ui/KpiCard';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { Section } from '../components/ui/Section';
import { contentInset, LEDGER_RADIUS } from '../components/ui/scroller-geometry';
import { TD, TR } from '../components/ui/table-anatomy';
import { useFormat } from '../hooks/useFormat';
import { useIsDesktop } from '../hooks/useIsDesktop';
import { useToday } from '../hooks/useToday';
import { useT } from '../i18n/useT';
import { useSettings } from '../state/settings';

/** The period control's slot: the select and the line that names its window. */
function PeriodSlot() {
  return (
    <Slot className="flex w-[272px] flex-col gap-1">
      <Block className="h-9 rounded-[9px]" />
      <div className="flex h-[16.5px] items-center">
        <Bar w="60%" />
      </div>
    </Slot>
  );
}

/** A button's slot, at the size and radius of the button it holds. */
const buttonSlot = (width: number) => <Block className="h-9 rounded-[10px]" style={{ width }} />;

/** A table's static header, as the real table draws it; `xirr` is a bar since the data picks its words. */
function Header({ labels, right = 1 }: { labels: string[]; right?: number }) {
  return (
    <thead>
      <tr className="text-left text-muted">
        {labels.map((label, i) => (
          <th key={label + i} className={`py-2 font-normal ${i >= right ? 'text-right' : ''}`}>
            {label}
          </th>
        ))}
      </tr>
    </thead>
  );
}

/** Three held rows under a table's header, each across every column. */
function TableRows({ columns }: { columns: number }) {
  return (
    <tbody>
      {[0, 1, 2].map((i) => (
        <tr key={i} className="border-t border-hairline">
          <td colSpan={columns} className="px-1 py-0">
            <Row className="h-[35.32px]" />
          </td>
        </tr>
      ))}
    </tbody>
  );
}

/** One record held under the list's last while its next page is out. */
export function BalancesMoreRecord() {
  return (
    <div data-placeholder-record className="rounded-[18px] p-4 even:bg-ink/3">
      <div className="flex items-center gap-3">
        <Block kind="avatar" className="size-9 rounded-full" />
        <Bar w="40%" />
      </div>
      <div className="mt-3 flex flex-col gap-2">
        <Row className="h-4" />
        <Row className="h-4" />
      </div>
    </div>
  );
}

/** The narrow shell's records: one glass card of three nested records, as `RecordList` draws
 *  them, each held with two lines of text in it. */
function RecordSlots() {
  return (
    <Card radius={24} className="flex flex-col p-1.5">
      {[0, 1, 2].map((i) => (
        <BalancesMoreRecord key={i} />
      ))}
    </Card>
  );
}

/** Three rows under the table's last while its next page is out, at the rows' own 36 px. */
export function BalancesMoreRows({ columns }: { columns: number }) {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <tr key={i} data-placeholder-more aria-hidden="true" className={TR}>
          <td colSpan={columns} className={TD}>
            <Row />
          </td>
        </tr>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------------------------

export function OverviewPlaceholder() {
  const f = useFormat();
  const t = useT();
  const today = useToday();
  const o = t.analytics.overview;
  return (
    <PlaceholderScreen>
      <ScreenHeader
        title={t.screen.overview.title}
        subtitle={t.screen.overview.subtitle(f.date(today))}
        actions={<PeriodSlot />}
      />
      {/* The hero at its real size: the figure and the change on their row, the rate line's bar
        under them (H3), and the area a block of its height. */}
      <Card data-hero radius={24} className="mb-7 flex flex-col overflow-hidden">
        <div className="px-[23px] pt-[21px] pb-3">
          <div className="text-label-figure text-muted">{o.totalCapital}</div>
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <Dash className="font-display text-display-capital max-md:text-display-capital-sm" />
            {/* The change wraps under the figure in a narrow hero, as the real row does. */}
            <Dash className="text-body max-lg:basis-full" />
          </div>
          <div className="mt-1 text-small">
            <Dash className="h-4" />
          </div>
        </div>
        <Block kind="chart" className="mx-px mb-px h-[110px]" />
      </Card>

      <Section icon={ChartLine} title={o.figures} className="mb-7">
        <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
          <KpiCard
            variant="tile"
            label={o.capitalGain}
            value={<Dash />}
            sub={<Dash className="h-4" />}
          />
          {/* Both sub-lines carry static words that wrap in a 360 tile, and fit one line from md. */}
          <KpiCard
            variant="tile"
            label={o.totalReturnNet}
            value={<Dash />}
            sub={
              <>
                <Dash className="h-4 max-md:h-8" />
                <Dash className="mt-1 h-4 max-md:h-8" />
              </>
            }
          />
          <KpiCard
            variant="tile"
            label={o.depositedReinvested}
            value={<Dash />}
            sub={<Dash className="h-4 max-md:h-8" />}
          />
          <KpiCard
            variant="tile"
            label={o.freeCash}
            value={<Dash />}
            sub={<Dash className="h-4" />}
          />
        </div>
      </Section>

      <div className="grid grid-cols-[1.6fr_1fr] items-start gap-x-3.5 gap-y-7 max-lg:grid-cols-1">
        <Section icon={Table} title={o.assets}>
          <Card radius={24} className="@container p-[22px]">
            {/* Each row holds its value line's block (H3) between the label and the figure, shown
              where the real row shows its line; below md, or in a card under 496, the figure
              wraps under them, as the real row folds. */}
            <div className="flex flex-col gap-3 px-1">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  data-placeholder-row
                  className="flex h-[18px] items-center gap-4 max-md:h-[42px] max-md:flex-wrap max-md:content-between max-md:gap-x-2 max-md:gap-y-1 @max-[496px]:h-[42px] @max-[496px]:flex-wrap @max-[496px]:content-between @max-[496px]:gap-x-2 @max-[496px]:gap-y-1 md:@min-[600px]:h-[22px]"
                >
                  <div className="flex-1 max-md:basis-[calc(100%-64px)] @max-[496px]:basis-[calc(100%-64px)]">
                    <Bar w="60%" />
                  </div>
                  <Block
                    kind="line"
                    className="hidden h-[22px] w-24 flex-none rounded-[6px] max-md:block max-md:h-5 max-md:w-14 @max-[496px]:block @max-[496px]:h-5 @max-[496px]:w-14 @min-[600px]:block"
                  />
                  <Bar w="22%" className="max-md:ml-auto @max-[496px]:ml-auto" />
                </div>
              ))}
            </div>
            <div className="my-4 h-px bg-hairline" />
            <Bar w="100%" />
          </Card>
        </Section>

        <Section icon={CircleDollarSign} title={o.payouts}>
          <div className="flex flex-col gap-3.5">
            <Card radius={24} className="px-[22px] py-5">
              <div className="mb-1.5 text-label-caps text-muted uppercase">{o.nextPayouts}</div>
              <Rows className="flex flex-col gap-2" rowClassName="h-[18px]" />
            </Card>

            <KpiCard
              label={o.incomeReceived}
              valueSize="income"
              value={<Dash />}
              sub={
                <>
                  <Dash className="h-4" />
                  <Dash className="h-4" />
                </>
              }
            />

            <Card radius={24} className="px-5 pt-5 pb-2">
              <div className="mb-1.5 text-label-caps text-muted uppercase">{o.rebalanceHint}</div>
              <div className="flex h-9 items-center">
                <Bar w="85%" />
              </div>
              {/* The link is a slot of its own height in the footer, the body a block. */}
              <div className="mt-3 flex h-[45px] items-center border-t border-hairline pt-1 max-md:h-[49px]">
                <Bar w="45%" />
              </div>
            </Card>
          </div>
        </Section>
      </div>
    </PlaceholderScreen>
  );
}

// ---------------------------------------------------------------------------------------------

/** A quote row nested in the card: the avatar, two lines for the name, the field and the unit it
 *  is in. */
function QuoteSlot() {
  return (
    <div
      data-placeholder-row
      className="relative h-[76px] rounded-2xl even:bg-ink/3 max-md:h-[128px]"
    >
      <Block kind="avatar" className="absolute top-3.5 left-5 size-12 rounded-full" />
      <Bar w="144px" className="absolute top-6 left-[84px] max-md:left-[76px]" />
      <Bar w="96px" className="absolute top-[41px] left-[84px] max-md:left-[76px]" />
      <Block
        kind="field"
        className="absolute top-5 right-[88px] h-9 w-40 rounded-[9px] max-md:top-[70px] max-md:right-[80px] max-md:left-5 max-md:h-11 max-md:w-auto max-md:rounded-[11px]"
      />
      <Bar w="32px" className="absolute top-8 right-5 max-md:top-[86px]" />
    </div>
  );
}

/** The day's rows while its own read is out: the one glass card the screen draws them in. */
export function QuoteRowsPlaceholder() {
  return (
    <Card radius={24} className="flex flex-col p-2">
      <QuoteSlot />
      <QuoteSlot />
      <QuoteSlot />
    </Card>
  );
}

export function DailyQuotesPlaceholder() {
  const t = useT();
  return (
    <PlaceholderScreen>
      <div className="mb-1 flex flex-wrap items-center gap-3">
        <h1 tabIndex={-1} className="text-title focus-ring-none">
          {t.screen.dailyQuotes.title}
        </h1>
        <Slot>
          <Block className="h-6 w-[132px] rounded-[6px]" />
        </Slot>
      </div>
      <p className="mb-[18px] text-body text-muted">{t.screen.dailyQuotes.subtitle}</p>

      <div className="grid grid-cols-[1.6fr_1fr] items-start gap-3.5 max-lg:grid-cols-1">
        <div className="min-w-0">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <Block className="h-9 w-[256.1px] rounded-[10px]" />
            <div className="flex items-center gap-2">
              <span aria-hidden="true" className="text-body whitespace-nowrap">
                {t.dailyQuotes.dateLabel}
              </span>
              <Block className="h-9 w-[130px] rounded-[9px]" />
            </div>
          </div>
          <QuoteRowsPlaceholder />
          <div className="mt-[18px] flex flex-wrap items-center gap-2.5">
            <Block className="h-10 w-[133.04px] rounded-[10px] max-md:h-11 max-md:rounded-[11px]" />
            <Block className="h-10 w-[184.6px] rounded-[10px] max-md:h-11 max-md:rounded-[11px]" />
            <div className="flex h-4 w-full items-center md:hidden">
              <Bar w="50%" />
            </div>
          </div>
        </div>

        <aside className="flex min-w-0 flex-col gap-3.5">
          <Card className="px-5 py-4">
            <div className="text-body font-semibold">{t.dailyQuotes.pendingChange.label}</div>
            <div className="mt-1.5 flex h-[18px] items-center">
              <Bar w="55%" />
            </div>
          </Card>
          <Card className="px-5 py-4">
            <div className="text-body font-semibold">{t.dailyQuotes.yieldSinceStart}</div>
            <Rows className="mt-2.5 flex flex-col" rowClassName="h-[29px]" />
            {/* 18.83, not 18: the link sits in a line box strutted by body's inherited 1.5 line. */}
            <div className="mt-3 flex h-[18.83px] items-center max-md:h-11">
              <Bar w="45%" />
            </div>
          </Card>
          <div className="flex h-4 items-center px-1 max-lg:hidden">
            <Bar w="50%" />
          </div>
        </aside>
      </div>
    </PlaceholderScreen>
  );
}

// ---------------------------------------------------------------------------------------------

const LEDGER_INSET = contentInset(LEDGER_RADIUS);

export function TransactionsPlaceholder() {
  const t = useT();
  return (
    <PlaceholderScreen>
      <ScreenHeader title={t.screen.transactions.title} subtitle={t.screen.transactions.subtitle} />
      <div className="grid grid-cols-[1.6fr_1fr] items-start gap-3.5 max-lg:grid-cols-1">
        {/* The form leads, as it does: it is the side block on the right and first when stacked. */}
        <Card
          radius={24}
          className="min-w-0 px-[23px] py-[21px] max-lg:max-w-[560px] lg:col-start-2 lg:row-start-1"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <div className="font-display text-h3">{t.transaction.title}</div>
            <span className="text-label-caps text-muted uppercase">{t.transaction.badge}</span>
          </div>
          <p className="mt-1 mb-3.5 text-small text-muted">{t.transaction.subtitle}</p>
          <Block kind="fields" className="h-[325px] rounded-[1px] max-md:h-[329px]" />
        </Card>
        <Card className="min-w-0 py-4 lg:col-start-1 lg:row-start-1">
          {/* The ledger's rows stand its Scroller's content inset in, so these do too. */}
          <div style={{ paddingLeft: LEDGER_INSET, paddingRight: LEDGER_INSET }}>
            <Rows
              className="flex flex-col"
              rowClassName="h-9 max-md:h-[60px] max-md:flex-col max-md:items-start max-md:justify-center max-md:gap-1.5"
            />
          </div>
        </Card>
      </div>
    </PlaceholderScreen>
  );
}

// ---------------------------------------------------------------------------------------------

export function YieldPlaceholder() {
  const t = useT();
  const desktop = useIsDesktop();
  // The device's period, as the table reads it, so the header does not swap its words on arrival.
  const windowed = useSettings((s) => s.period) !== 'all';
  const a = t.analytics;
  return (
    <PlaceholderScreen>
      <ScreenHeader
        title={t.screen.yield.title}
        subtitle={t.screen.yield.subtitle}
        actions={<PeriodSlot />}
      />
      {/* Four panels, as wave 23's L2 render draws: the assets are not known before the read. */}
      <Card radius={24} className="mb-3.5 p-[22px]">
        <YieldGridBlocks panels={4} />
      </Card>
      {desktop ? (
        <Card radius={24} className="px-[22px] py-2.5">
          <table className="w-full min-w-[780px] border-collapse text-table">
            <thead>
              <tr className="text-left text-muted">
                {[
                  a.asset,
                  windowed ? a.periodBase : a.invested,
                  a.valueNow,
                  windowed ? a.deltaPeriod : a.deltaTotal,
                  a.annualized,
                  a.totalReturn,
                ].map((label, i) => (
                  <th key={label} className={`py-2 font-normal ${i > 0 ? 'text-right' : ''}`}>
                    {label}
                  </th>
                ))}
                <th className="py-2 text-right font-normal">
                  <Block className="ml-auto h-3 w-[72px] rounded-[3px]" />
                </th>
                <th className="py-2 text-right font-normal">{a.vsExpected}</th>
              </tr>
            </thead>
            <TableRows columns={8} />
          </table>
          <div className="mt-2.5 flex flex-col">
            {['92%', '88%', '40%'].map((w) => (
              <div key={w} className="flex h-4 items-center">
                <Bar w={w} />
              </div>
            ))}
          </div>
        </Card>
      ) : (
        <RecordSlots />
      )}
    </PlaceholderScreen>
  );
}

// ---------------------------------------------------------------------------------------------

export function BalancesPlaceholder() {
  const t = useT();
  const desktop = useIsDesktop();
  const a = t.analytics;
  return (
    <PlaceholderScreen>
      <ScreenHeader title={t.screen.balances.title} subtitle={t.screen.balances.subtitle} />
      <Card radius={24} className="mb-3.5 p-[22px] max-md:mb-4">
        <Block kind="chart" className="h-[260px] rounded-[6px]" />
      </Card>
      {/* The legal line's room, which the screen holds between its chart and rows below md. */}
      {!desktop && <div aria-hidden className="mb-4 h-4" />}
      <BalancesTablePlaceholder desktop={desktop} headers={[a.snapshot, a.cash, a.totalUah]} />
    </PlaceholderScreen>
  );
}

/** The table of snapshots while `/view/balances` is out: three rows and the count line. The
 *  screen shows it itself once the view is in hand and the page is not. */
export function BalancesTablePlaceholder({
  desktop,
  headers,
}: {
  desktop: boolean;
  headers: string[];
}) {
  return desktop ? (
    <Card radius={24} className="px-[22px] py-2.5">
      <table className="w-full min-w-[640px] border-collapse text-table">
        <Header labels={headers} />
        <TableRows columns={headers.length} />
      </table>
      <div className="mt-2.5 flex h-4 items-center">
        <Bar w="30%" />
      </div>
    </Card>
  ) : (
    <RecordSlots />
  );
}

// ---------------------------------------------------------------------------------------------

export function PayoutsPlaceholder() {
  const t = useT();
  const desktop = useIsDesktop();
  const a = t.analytics;
  return (
    <PlaceholderScreen>
      <ScreenHeader title={t.screen.payouts.title} subtitle={t.screen.payouts.subtitle} />
      <div className="mb-3.5 grid grid-cols-[1.6fr_1fr] items-start gap-3.5 max-lg:grid-cols-1">
        <Card radius={24} className="p-[22px]">
          <div className="mb-2 flex gap-4 text-small text-muted">
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-[3px] bg-payout-dividend" />
              {a.dividends}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-[3px] bg-payout-coupon" />
              {a.coupons}
            </span>
          </div>
          <Block kind="chart" className="h-[240px] rounded-[6px]" />
        </Card>
        <div className="flex flex-col gap-3.5">
          <KpiCard label={a.receivedTotal} value={<Dash />} sub={<Dash className="h-4" />} />
          <Card radius={24} className="px-[22px] py-5">
            <div className="mb-1.5 text-label-caps text-muted uppercase">{a.upcoming}</div>
            <Rows className="flex flex-col gap-2" rowClassName="h-[18px]" />
          </Card>
          <KpiCard
            label={a.reinvested}
            valueSize="md"
            value={<Dash />}
            sub={<Dash className="h-4" />}
          />
        </div>
      </div>
      {desktop ? (
        <Card radius={24} className="px-[22px] py-2.5">
          <table className="w-full min-w-[720px] border-collapse text-table">
            <thead>
              <tr className="text-left text-muted">
                {[a.date, a.asset, a.type].map((label) => (
                  <th key={label} className="py-2 font-normal">
                    {label}
                  </th>
                ))}
                {[a.amountUah, a.withheldUah, a.netOfTaxUah].map((label) => (
                  <th key={label} className="py-2 text-right font-normal">
                    {label}
                  </th>
                ))}
                <th className="py-2 font-normal">{a.destination}</th>
              </tr>
            </thead>
            <TableRows columns={7} />
          </table>
        </Card>
      ) : (
        <RecordSlots />
      )}
    </PlaceholderScreen>
  );
}

// ---------------------------------------------------------------------------------------------

export function AttributesPlaceholder() {
  const t = useT();
  return (
    <PlaceholderScreen>
      <ScreenHeader title={t.screen.attributes.title} subtitle={t.screen.attributes.subtitle} />
      <div className="grid grid-cols-2 gap-3.5 max-md:grid-cols-1">
        {[0, 1, 2].map((i) => (
          // The item's geometry: the avatar, the name and its line, the hero, then the chart's period
          // row and its plot (wave 35).
          <Card key={i} radius={24} className="p-[22px]">
            <div className="flex items-center gap-3">
              <Block kind="avatar" className="size-11 flex-none rounded-full" />
              <div className="flex flex-1 flex-col gap-2">
                <Bar w="45%" />
                <Bar w="65%" />
              </div>
            </div>
            <Block kind="hero" className="mt-4 h-9 w-[40%] rounded-[9px]" />
            <div className="mt-4 flex items-center" style={{ height: 22 }}>
              <Bar w="30%" />
            </div>
            <Block kind="chart" className="h-[120px] rounded-[6px]" />
          </Card>
        ))}
      </div>
    </PlaceholderScreen>
  );
}

// ---------------------------------------------------------------------------------------------

export function SeasonalityPlaceholder() {
  const t = useT();
  const s = t.analytics.seasonality;
  return (
    <PlaceholderScreen>
      <ScreenHeader
        title={t.screen.seasonality.title}
        subtitle={t.screen.seasonality.subtitle}
        actions={<PeriodSlot />}
      />
      <Card radius={24} className="mb-3.5 p-[22px]">
        <Slot className="mb-3 flex justify-end">
          <Block className="h-[38px] w-[132px] rounded-[11px]" />
        </Slot>
        <Block kind="chart" className="h-[230px] rounded-[6px]" />
        <div className="mt-2 text-small text-muted">{t.analytics.prose.seasonalityNote}</div>
      </Card>
      <div className="grid grid-cols-3 gap-3.5 max-md:grid-cols-1">
        <Conclusion label={s.incomeAnchor} />
        <Conclusion label={s.couponSeason} />
        <Conclusion label={s.quietStretch} />
      </div>
    </PlaceholderScreen>
  );
}

/** A finding card: its name, and two lines for what the data will say. */
function Conclusion({ label }: { label: string }) {
  return (
    <Card radius={24} className="px-[22px] py-5">
      <div className="mb-1 text-label-caps text-muted uppercase">{label}</div>
      <div className="flex flex-col gap-2 py-0.5">
        <Bar w="90%" />
        <Bar w="60%" />
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------

export function PortfolioPlaceholder() {
  const t = useT();
  const desktop = useIsDesktop();
  const a = t.analytics;
  const p = a.portfolio;
  return (
    <PlaceholderScreen>
      <ScreenHeader
        title={t.screen.portfolio.title}
        subtitle={t.screen.portfolio.subtitle}
        actions={buttonSlot(64)}
      />
      {desktop ? (
        <Card radius={24} className="mb-3.5 px-[22px] py-2.5">
          <table className="w-full border-collapse text-table">
            <Header
              labels={[
                a.asset,
                a.yieldType,
                a.invested,
                a.ofItReinvested,
                a.valueNow,
                a.capitalGainUah,
                a.capitalGainPct,
                a.share,
              ]}
              right={2}
            />
            <TableRows columns={8} />
          </table>
          <div className="mt-2.5 text-small text-muted">{a.prose.capitalGainNote}</div>
        </Card>
      ) : (
        <div className="mb-3.5">
          <RecordSlots />
        </div>
      )}
      <div className="grid grid-cols-3 gap-3.5 max-md:grid-cols-1">
        <KpiCard
          label={p.bestPerformer}
          valueSize="sm"
          value={<Dash />}
          sub={<Dash className="h-4" />}
        />
        <KpiCard label={p.laggard} valueSize="sm" value={<Dash />} sub={<Dash className="h-4" />} />
        <KpiCard
          label={p.incomeEngine}
          valueSize="sm"
          value={<Dash />}
          sub={<Dash className="h-4" />}
        />
      </div>
    </PlaceholderScreen>
  );
}

// ---------------------------------------------------------------------------------------------

export function AllocationPlaceholder() {
  const t = useT();
  const al = t.analytics.allocation;
  return (
    <PlaceholderScreen>
      <ScreenHeader
        title={t.screen.allocation.title}
        subtitle={t.screen.allocation.subtitle}
        actions={buttonSlot(64)}
      />
      <div className="grid grid-cols-[340px_1fr] items-start gap-3.5 max-lg:grid-cols-1">
        <Card radius={24} className="flex flex-col p-[22px]">
          <div className="flex h-[26px] items-center">
            <Bar w="40%" />
          </div>
          <div className="mb-3 flex h-[14px] items-center">
            <Bar w="55%" />
          </div>
          <Block kind="chart" className="h-7 w-full rounded-[6px]" />
          <Rows className="mt-2.5 flex w-full flex-col gap-1.5" rowClassName="h-4" />
        </Card>
        <div className="flex flex-col gap-3.5">
          <Card radius={24} className="p-[22px]">
            <div className="mb-3.5 text-label-caps text-muted uppercase">{al.currentVsTarget}</div>
            <Rows className="flex flex-col gap-3.5" rowClassName="h-[34px]" />
          </Card>
          <Card radius={24} className="px-[23px] py-[21px]">
            <div className="mb-2 text-label-caps text-muted uppercase">{al.rebalancePlan}</div>
            <Rows className="flex flex-col gap-2" rowClassName="h-[18px]" />
          </Card>
        </div>
      </div>
    </PlaceholderScreen>
  );
}
