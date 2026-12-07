import { useMemo, type ReactNode } from 'react';

import { AttributeChart, ITEM_PLOT, ITEM_ROW } from '../components/charts/AttributeChart';
import { Bar, Block } from '../components/loading/Placeholder';
import { AssetAvatar } from '../components/ui/AssetAvatar';
import { Card } from '../components/ui/Card';
import { Fact } from '../components/ui/RecordCard';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { useHold } from '../hooks/loading';
import { seriesQuery, useSeries, useView } from '../hooks/queries';
import { selectAttributes } from '../hooks/slices';
import {
  derivedYtmPct,
  type AttributeCard,
  type BondCard,
  type MarketCard,
  type PayoutScheduleFact,
} from '@quirenote/core/view/attributes';
import { useInzhurAssets } from '../hooks/useInzhurAssets';
import { useFormat } from '../hooks/useFormat';
import type { Dict } from '../i18n/messages';
import { useT } from '../i18n/useT';

function payoutScheduleLabel(fact: PayoutScheduleFact, t: Dict): string {
  const base = t.asset.schedule[fact.schedule];
  return fact.day ? `${base} · ~${t.dates.dayOfMonth(fact.day)}` : base;
}

export function Attributes() {
  const f = useFormat();
  const t = useT();
  const { cards: served, transactions } = useView(selectAttributes);
  // The curve /yield's «Від початку» reads, one read for every item; its cache is shared with /yield.
  const series = useSeries('all')?.series;
  const held = useHold(series === undefined, [seriesQuery('all').queryKey]);
  // WHATEVER THE APP ALREADY HAS — `data` when a fetch has run this session,
  // otherwise the last-good cache. This screen deliberately does NOT trigger a
  // fetch: a reference table that quietly hits the provider on open is what the
  // picker's "first open, never on mount" rule exists to prevent.
  const { data, lastGood } = useInzhurAssets();
  const feed = (data ?? lastGood)?.feed;
  // THE FEED IS THIS DEVICE'S, so the view's cards carry no YTM and it is laid over them here
  // (*External sources*). MEMOIZED because it is the expensive one: per bond it rebuilds the feed's
  // ref Map and runs `impliedYield`'s bisection over the whole payment schedule.
  const cards = useMemo(
    () =>
      served.map((card): AttributeCard =>
        card.kind === 'bond'
          ? { ...card, ytm: derivedYtmPct(card.asset, transactions, feed) }
          : card,
      ),
    [served, transactions, feed],
  );

  const assets = cards.map((card) => card.asset);

  return (
    <div>
      <ScreenHeader title={t.screen.attributes.title} subtitle={t.screen.attributes.subtitle} />
      <div aria-busy={held || undefined} className="grid grid-cols-2 gap-3.5 max-md:grid-cols-1">
        {cards.map((card) => {
          const a = card.asset;
          return (
            <Card key={a.id} radius={24} data-asset={a.id} className="p-[22px]">
              <div className="flex items-center gap-3">
                <AssetAvatar code={a.code} colorKey={a.colorKey} size={44} />
                <div className="min-w-0 flex-1">
                  <h2 className="m-0 truncate text-h3" title={a.name}>
                    {a.name}
                  </h2>
                  {/* Wraps rather than truncates: «без погашення» is the part a cut would lose. */}
                  <div className="text-small text-muted">
                    {card.kind === 'bond'
                      ? t.analytics.attributes.kindBond(t.asset.yieldLong[a.yieldType])
                      : t.analytics.attributes.kindFund(t.asset.yieldLong[a.yieldType])}
                  </div>
                </div>
              </div>
              {card.kind === 'bond' ? <BondBody card={card} /> : <MarketBody card={card} />}
              {series === undefined ? (
                held ? (
                  <ChartHeld />
                ) : (
                  <div className="mt-4" style={{ height: ITEM_ROW + ITEM_PLOT }} />
                )
              ) : (
                <AttributeChart
                  series={series}
                  asset={a}
                  assets={assets}
                  transactions={transactions}
                  toMaturity={card.kind === 'bond' ? card.toMaturity : undefined}
                />
              )}
              {/* F1, in a fixed order; nothing the hero or the chart's row already shows. */}
              <dl className="m-0 mt-4 grid grid-cols-2 gap-x-4.5 gap-y-2.5">
                {card.kind === 'bond' ? (
                  <Fact label={t.analytics.attributes.coupon}>
                    {/* The coupon this POSITION pays, from the rate and the ledger's units. */}
                    {card.coupon === undefined
                      ? '—'
                      : `${f.moneyWhole(card.coupon)} ${t.asset.couponFrequency[a.payoutSchedule]}`}
                  </Fact>
                ) : (
                  <Fact label={t.analytics.attributes.payoutSchedule}>
                    {payoutScheduleLabel(card.payoutSchedule, t)}
                  </Fact>
                )}
                <Fact label={t.analytics.attributes.targetShare}>
                  {f.pctPlain(a.targetPct, Number.isInteger(a.targetPct) ? 0 : 1)}
                </Fact>
                {card.kind === 'bond' ? (
                  <Fact label={t.analytics.attributes.nextCoupon}>
                    {/* The walk, not `a.nextCoupon`: the transaction form never moves the pointer,
                        so a payout recorded there leaves it settled. No `dismissed`: a Skip pays nothing. */}
                    {card.nextCoupon ? f.date(card.nextCoupon) : '—'}
                  </Fact>
                ) : (
                  <Fact label={t.analytics.attributes.expected}>{f.pctPlain(a.expectedPct)}</Fact>
                )}
                {card.kind === 'bond' && (
                  <Fact label={t.analytics.attributes.maturity}>
                    {a.maturity === undefined || card.toMaturity === undefined ? (
                      '—'
                    ) : (
                      <>
                        {f.date(a.maturity)}
                        <div data-fact-note className="font-sans text-label font-normal text-muted">
                          {card.toMaturity.kind === 'matured'
                            ? t.analytics.attributes.matured
                            : t.analytics.attributes.daysLeft(card.toMaturity.daysLeft)}
                        </div>
                      </>
                    )}
                  </Fact>
                )}
              </dl>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

/** H1: one figure with «/ рік», then its caption; what follows the caption sits under it. */
function Hero({
  figure,
  caption,
  children,
}: {
  figure: ReactNode;
  caption: ReactNode;
  children?: ReactNode;
}) {
  const t = useT();
  return (
    <div className="mt-4">
      <div data-hero className="flex items-baseline gap-2">
        {figure}
        <span className="text-body text-muted">{t.analytics.perYear}</span>
      </div>
      <div data-hero-caption className="text-label text-muted">
        {caption}
      </div>
      {children}
    </div>
  );
}

/** The chart's place while the curve is out: the period row's bar and the plot's block, at the
 *  signed placeholder's geometry (wave 23's L2). */
function ChartHeld() {
  return (
    <div className="mt-4" aria-hidden>
      <div className="flex items-center" style={{ height: ITEM_ROW }}>
        <Bar w="30%" />
      </div>
      {/* Literal, for Tailwind's scan: ITEM_PLOT's 120. */}
      <Block kind="chart" className="h-[120px] rounded-[6px]" />
    </div>
  );
}

function MarketBody({ card }: { card: MarketCard }) {
  const f = useFormat();
  const t = useT();
  const at = t.analytics.attributes;
  const { actualAnnualized: actual, shortBasis } = card;
  return (
    <Hero
      figure={
        actual === undefined ? (
          <span className="font-display text-display-hero">—</span>
        ) : (
          // The mark is `/yield`'s (`shortBasisIn`): one figure greyed there and painted green
          // here would be called trustworthy and untrustworthy at once, one tab apart.
          <span
            className={`font-display text-display-hero ${shortBasis ? 'text-muted' : actual < 0 ? 'text-neg' : 'text-pos'}`}
            title={shortBasis ? t.analytics.prose.shortBasisNote : undefined}
          >
            {f.pct(actual, 1)}
          </span>
        )
      }
      caption={actual === undefined ? at.actualNotYet : at.actualCaption}
    />
  );
}

function BondBody({ card }: { card: BondCard }) {
  const f = useFormat();
  const t = useT();
  const at = t.analytics.attributes;
  const { asset: a } = card;
  // Disclosed as visible text when the printed figures differ: the rest of the app measures
  // against the stored `expectedPct`, and comparing strings keeps it from naming no difference.
  const shown = f.pctPlain(card.ytm ?? a.expectedPct);
  const differs = card.ytm !== undefined && shown !== f.pctPlain(a.expectedPct);
  return (
    <Hero
      figure={<span className="font-display text-display-hero">{shown}</span>}
      caption={at.ytmAtPurchase}
    >
      {differs && (
        <div className="mt-1 text-label text-muted">
          {t.analytics.prose.ytmDerived(f.pctPlain(a.expectedPct))}
        </div>
      )}
    </Hero>
  );
}
