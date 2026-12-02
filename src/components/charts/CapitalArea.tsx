import { useId } from 'react';
import { Area, AreaChart, ResponsiveContainer, YAxis } from 'recharts';

import { CHART } from '@quirenote/core/colors';
import type { BalanceChartPoint } from '@quirenote/core/view/balances';
import { CHART_MOTION } from './anatomy';

// The /overview hero's area (shell.md § Page): axis-less, no grid and no tooltip, a word-sized
// picture of the capital whose figures stand above it. The y range is the window's own, so the
// period's move fills the height; the change printed beside it carries the scale.
/** The window's min to max; a flat window sits at the top over a full fill, not half way up. */
const ownRange = ([min, max]: readonly [number, number]): [number, number] =>
  min === max ? [min - 1, max] : [min, max];

export function CapitalArea({ data }: { data: BalanceChartPoint[] }) {
  const fillId = useId();
  // One point draws no area; the box keeps its height so the card does not jump.
  if (data.length < 2) return null;
  return (
    <ResponsiveContainer width="100%" height="100%">
      {/* No keyboard layer: with no tooltip it would be an unnamed stop that says nothing. */}
      <AreaChart
        data={data}
        margin={{ top: 2, right: 0, left: 0, bottom: 0 }}
        accessibilityLayer={false}
      >
        <defs>
          <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={CHART.accent} stopOpacity={0.26} />
            <stop offset="1" stopColor={CHART.accent} stopOpacity={0} />
          </linearGradient>
        </defs>
        <YAxis hide domain={ownRange} />
        <Area
          type="monotone"
          dataKey="total"
          stroke={CHART.accent}
          strokeWidth={1.6}
          strokeLinejoin="round"
          strokeLinecap="round"
          fill={`url(#${fillId})`}
          // 1, because recharts defaults it to 0.6 and it multiplies with the stops.
          fillOpacity={1}
          dot={false}
          activeDot={false}
          {...CHART_MOTION}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
