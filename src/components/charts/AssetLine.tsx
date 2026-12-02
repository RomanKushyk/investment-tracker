import { Line, LineChart, ResponsiveContainer, YAxis } from 'recharts';

import { SERIES } from '@quirenote/core/colors';
import type { ColorKey } from '@quirenote/core/types';
import type { AssetValuePoint } from '@quirenote/core/view/balances';
import { CHART_MOTION } from './anatomy';

// An /overview asset row's line (shell.md § Page, H3): a word-sized picture of the value beside it,
// axis-less, in the asset's hue with no fill. A day the series holds no value for the asset is a
// null point, so the line breaks there instead of dropping to 0.
/** The series' min to max; a flat one runs across the middle. */
const ownRange = ([min, max]: readonly [number, number]): [number, number] =>
  min === max ? [min - 1, max + 1] : [min, max];

export function AssetLine({
  data,
  dataKey,
  colorKey,
}: {
  data: AssetValuePoint[];
  dataKey: string;
  colorKey: ColorKey;
}) {
  // Under two points draws nothing, as one would be a stray dot; the row's box keeps its place.
  if (data.filter((p) => typeof p[dataKey] === 'number').length < 2) return null;
  return (
    <ResponsiveContainer width="100%" height="100%">
      {/* No keyboard layer: with no tooltip it would be an unnamed stop that says nothing. The
        1 px margin keeps the 1.6 stroke inside the box at the range's ends. */}
      <LineChart
        data={data}
        margin={{ top: 1, right: 1, bottom: 1, left: 1 }}
        accessibilityLayer={false}
      >
        <YAxis hide domain={ownRange} />
        <Line
          type="monotone"
          dataKey={dataKey}
          stroke={SERIES[colorKey].main}
          strokeWidth={1.6}
          strokeLinejoin="round"
          strokeLinecap="round"
          dot={false}
          activeDot={false}
          {...CHART_MOTION}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
