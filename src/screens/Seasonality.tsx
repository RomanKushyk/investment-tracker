import { useMemo, useState } from 'react';

import { ScreenLegalLine } from '../app/LegalLine';
import { SeasonalityBars } from '../components/charts/SeasonalityBars';
import {
  seasonalityDayPoints,
  seasonalityMonthPoints,
} from '../components/charts/seasonality-labels';
import { Card } from '../components/ui/Card';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { REMINDER_STRIP_CAP } from '../components/ui/reminder-labels';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { useView } from '../hooks/queries';
import { seasonalityOf } from '../hooks/slices';
import { usePeriodWindow } from '../hooks/usePeriodWindow';
import { shortLabel } from './daily-quotes/quotes';
import { useFormat } from '../hooks/useFormat';
import { useT } from '../i18n/useT';

// A token, not a word: the phrase is prepositional in Ukrainian and adverbial in
// English, so only the dictionary can spell it.
function dayPart(day: number): 'early' | 'mid' | 'late' {
  if (day <= 10) return 'early';
  if (day <= 20) return 'mid';
  return 'late';
}

export function Seasonality() {
  const f = useFormat();
  const t = useT();

  const { period, control } = usePeriodWindow();
  // Every FLOW figure here reads the windowed ledger, so a bar and the card beneath it
  // are on the same side of the boundary (`seasonalityView`).
  const { seasonality: view, assets } = useView(seasonalityOf[period]);

  /**
   * THE AXIS TOGGLE IS EPHEMERAL, and that is forced: the day buckets are what
   * the reference draws, the subtitle follows the axis, and the three insight cards are
   * written about days, so persisting it would make one press change all of them
   * on every future visit. The mirror of the nav groups, which reached the
   * opposite answer for the opposite reason.
   */
  const [axis, setAxis] = useState<'day' | 'month'>('day');
  const { anchor, anchorAsset, anchorGrowth: growth, bigBond: big, bigBondInfo: bigInfo } = view;

  // A bond with no season to name has no words: the card lists the rest, one sentence for one
  // and a row each for more (`REMINDER_STRIP_CAP`, as the reminder strip's).
  const others = view.otherBonds.flatMap(({ asset: o, info, month }) =>
    info && month
      ? [
          {
            id: o.id,
            words: [
              shortLabel(o),
              t.analytics.seasonality.dayPart[dayPart(info.day)],
              t.dates.monthIn[month - 1],
            ] as const,
          },
        ]
      : [],
  );

  const monthData = useMemo(
    () => seasonalityMonthPoints(view.months, assets, f.numWhole),
    [view, assets, f],
  );
  const chartData = useMemo(
    () => seasonalityDayPoints(view.days, assets, f.numWhole, t.importing.count.assets),
    [view, assets, f, t],
  );

  return (
    <div>
      {/* `control` is `undefined` rather than an element rendering null, so
          `ScreenHeader`'s empty-dataset branch survives. */}
      <ScreenHeader
        title={t.screen.seasonality.title}
        subtitle={
          axis === 'month' ? t.screen.seasonality.subtitleByMonth : t.screen.seasonality.subtitle
        }
        actions={control}
      />

      <Card radius={24} className="mb-3.5 p-[22px]">
        {/* A CONTROL THAT CHANGES ONE CHART SITS ON THAT CHART, where the period control
            that changes a whole screen sits in its header. */}
        <div className="mb-3 flex justify-end">
          <SegmentedControl
            aria-label={t.analytics.seasonality.axisAriaLabel}
            value={axis}
            onChange={(a) => setAxis(a)}
            options={[
              { value: 'day', label: t.analytics.seasonality.axisByDay },
              { value: 'month', label: t.analytics.seasonality.axisByMonth },
            ]}
          />
        </div>
        <SeasonalityBars data={axis === 'day' ? chartData : monthData} axis={axis} />
        <div className="mt-2 text-small text-muted">
          {axis === 'month'
            ? t.analytics.prose.seasonalityNoteByMonth
            : t.analytics.prose.seasonalityNote}
        </div>
      </Card>

      <div className="grid grid-cols-3 gap-3.5 max-md:grid-cols-1">
        <Card radius={24} className="px-[22px] py-5">
          <div className="mb-1 text-label-caps text-muted uppercase">
            {t.analytics.seasonality.incomeAnchor}
          </div>
          <div className="text-body">
            {anchor && anchorAsset && growth ? (
              <>
                <strong>{t.analytics.seasonality.anchorDay(anchor.day)}</strong>
                {t.analytics.seasonality.anchorRest(
                  shortLabel(anchorAsset),
                  t.analytics.seasonality.frequency[anchorAsset.payoutSchedule],
                  f.moneyWhole(growth.first),
                  f.moneyWhole(growth.last),
                )}
              </>
            ) : (
              t.analytics.seasonality.anchorEmpty
            )}
          </div>
        </Card>

        <Card radius={24} className="px-[22px] py-5">
          <div className="mb-1 text-label-caps text-muted uppercase">
            {t.analytics.seasonality.couponSeason}
          </div>
          <div className="text-body">
            {big && bigInfo ? (
              <>
                <strong>
                  {t.analytics.seasonality.couponMonths(
                    bigInfo.months.map((m) => t.dates.monthFull[m - 1]).join(t.dates.listAnd),
                    bigInfo.day,
                  )}
                </strong>
                {t.analytics.seasonality.couponRest(shortLabel(big), bigInfo.months.length)}
                {others.length === 1 && (
                  <span>{t.analytics.seasonality.couponOther(...others[0].words)}</span>
                )}
                .
                {others.length > 1 && (
                  <ul className="mt-1.5 flex flex-col gap-1">
                    {others.slice(0, REMINDER_STRIP_CAP).map((o) => (
                      <li key={o.id}>{t.analytics.seasonality.couponOtherRow(...o.words)}</li>
                    ))}
                    {others.length > REMINDER_STRIP_CAP && (
                      <li className="text-muted">
                        {t.analytics.seasonality.moreBonds(others.length - REMINDER_STRIP_CAP)}
                      </li>
                    )}
                  </ul>
                )}
              </>
            ) : (
              t.analytics.seasonality.couponEmpty
            )}
          </div>
        </Card>

        <Card radius={24} className="px-[22px] py-5">
          <div className="mb-1 text-label-caps text-muted uppercase">
            {t.analytics.seasonality.quietStretch}
          </div>
          <div className="text-body">
            {view.quiet ? (
              <>
                <strong>{t.analytics.seasonality.quietDays(view.quiet.from, view.quiet.to)}</strong>
                {t.analytics.seasonality.quietRest}
              </>
            ) : (
              t.analytics.seasonality.quietEmpty
            )}
          </div>
        </Card>
      </div>
      <ScreenLegalLine />
    </div>
  );
}
