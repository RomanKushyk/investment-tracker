import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  XAxis,
  YAxis,
  getRelativeCoordinate,
  useXAxisScale,
} from 'recharts';
import type { DotItemDotProps, MouseHandlerDataParam } from 'recharts';

import { CHART, CHART_CURSOR_LINE, SERIES } from '@quirenote/core/colors';
import { addDays } from '@quirenote/core/dates';
import type { Asset } from '@quirenote/core/types';
import { useFormat } from '../../hooks/useFormat';
import { TapPinPlot, useTooltipTrigger } from '../../hooks/useTooltipTrigger';
import { useT } from '../../i18n/useT';
import { CHART_MOTION, TICK, ringed } from './anatomy';
import { itemChart, pastLastPoint, type ItemChartInput, type ItemLine } from './attribute-chart';
import { ChartTooltip } from './ChartTooltip';
import { yieldAxisWidth, yieldTickLabel, yieldValueLabel } from './yield-axis';
import { nameOf } from './yield-lines';

/** The item's period row and plot, as `attributes-chart.md`'s renders draw them. */
export const ITEM_ROW = 22;
export const ITEM_PLOT = 120;

/** «Атрибути»'s item chart (`attributes-chart.md` § Signed): the asset's yield since the line's
 *  first priced day, in a chart of its own built from /yield's parts, so «Окремо»'s redesign cannot
 *  move it. */
export function AttributeChart(input: ItemChartInput) {
  const f = useFormat();
  const at = useT().analytics.attributes;
  const { asset } = input;
  const chart = itemChart(input);
  const since = at.since(f.date(asset.firstPurchase));
  if (chart.kind === 'none') {
    return (
      <div data-attr-chart className="mt-4">
        <Row since={since} value="—" inset={0} />
        <div
          data-attr-chart-empty
          className="flex items-center justify-center border-b border-hairline px-4 text-center text-small text-muted"
          style={{ height: ITEM_PLOT }}
        >
          {at.lineNotYet}
        </div>
      </div>
    );
  }
  return <Plot asset={asset} chart={chart} since={since} />;
}

function Row({ since, value, inset }: { since: string; value: string; inset: number }) {
  return (
    <div
      data-attr-chart-row
      className="flex items-baseline justify-between gap-2 text-small text-muted"
      style={{ height: ITEM_ROW, paddingLeft: inset, paddingRight: 10 }}
    >
      <span>{since}</span>
      <span data-attr-chart-value className="font-mono">
        {value}
      </span>
    </div>
  );
}

/** Reports where the line's last point stands on the plot, from inside the chart. */
function LastPointProbe({ x, onPx }: { x: number; onPx: (px: number | undefined) => void }) {
  const px = useXAxisScale()?.(x);
  useEffect(() => onPx(px), [px, onPx]);
  return null;
}

function Plot({ asset, chart, since }: { asset: Asset; chart: ItemLine; since: string }) {
  const f = useFormat();
  const { rows, lastIdx, lastX, end, xTicks, axis, others, final, first } = chart;
  const { reference, extension, close } = chart;
  const pin = useTooltipTrigger(rows);
  const color = SERIES[asset.colorKey].main;
  const pct = yieldValueLabel(f);
  const label = yieldTickLabel(f, axis.decimals);
  const axisWidth = yieldAxisWidth(axis.ticks.map(label));

  const [past, setPast] = useState(false);
  const lastPx = useRef<number | undefined>(undefined);
  const onPx = useCallback((px: number | undefined) => void (lastPx.current = px), []);
  const read = (event: MouseEvent<SVGGraphicsElement>) =>
    lastPx.current !== undefined &&
    pastLastPoint(getRelativeCoordinate(event).relativeX, lastPx.current);
  const dashed = {
    stroke: color,
    strokeOpacity: 0.45,
    strokeWidth: 2,
    strokeDasharray: '4 4',
  };

  return (
    <div data-attr-chart className="mt-4">
      <Row since={since} value={pct(final)} inset={axisWidth} />
      <ResponsiveContainer width="100%" height={ITEM_PLOT}>
        <LineChart
          data={rows}
          margin={{ top: 8, right: 10, left: 0, bottom: 0 }}
          onClick={(data: MouseHandlerDataParam, event) => {
            pin.onClick(data, event);
            setPast(read(event));
          }}
          onMouseMove={(_, event) => setPast(read(event))}
          onMouseLeave={() => setPast(false)}
        >
          <TapPinPlot probe={pin.probe} />
          <LastPointProbe x={lastX} onPx={onPx} />
          <CartesianGrid stroke={CHART.hairline} vertical={false} syncWithTicks />
          <XAxis
            dataKey="x"
            type="number"
            domain={end === 0 ? [-1, 1] : [0, end]}
            ticks={xTicks}
            tickFormatter={(x: number) => f.dateShort(addDays(first, x))}
            tick={TICK}
            axisLine={{ stroke: CHART.hairline }}
            tickLine={false}
          />
          <YAxis
            domain={axis.domain}
            ticks={axis.ticks}
            interval={0}
            tickFormatter={label}
            tick={TICK}
            axisLine={false}
            tickLine={false}
            width={axisWidth}
          />
          <ReferenceLine y={0} stroke={CHART.fieldBorder} strokeWidth={1} />
          {close !== undefined && (
            <ReferenceLine x={close} stroke={CHART.fieldBorder} strokeWidth={1} />
          )}
          {reference && (
            <ReferenceLine
              segment={[
                { x: reference.x0, y: reference.y0 },
                { x: reference.x1, y: reference.y1 },
              ]}
              {...dashed}
            />
          )}
          {extension && (
            <>
              <ReferenceLine
                segment={[
                  { x: extension.x0, y: extension.y0 },
                  { x: extension.x1, y: extension.y1 },
                ]}
                {...dashed}
              />
              <ReferenceDot
                x={extension.x1}
                y={extension.y1}
                shape={({ cx = 0, cy = 0 }: { cx?: number; cy?: number }) => (
                  <g>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={4}
                      fill={CHART.card}
                      stroke={color}
                      strokeWidth={2}
                    />
                    <text {...TICK} x={cx - 10} y={cy + 4} textAnchor="end">
                      {pct(extension.label)}
                    </text>
                  </g>
                )}
              />
            </>
          )}
          {/* The asset's own point alone, and nothing read past the line's last one. */}
          <ChartTooltip
            pin={{ trigger: pin.trigger, active: past ? false : pin.active }}
            cursor={CHART_CURSOR_LINE}
            formatLabel={(x) => f.dateShort(addDays(first, Number(x)))}
            formatValue={pct}
            formatName={() => nameOf(asset)}
          />
          {others.map((o) => (
            <Line
              key={o.id}
              type="monotone"
              dataKey={o.id}
              stroke={CHART.faint}
              strokeWidth={1}
              strokeOpacity={0.6}
              dot={false}
              activeDot={false}
              tooltipType="none"
              {...CHART_MOTION}
            />
          ))}
          <Line
            type="monotone"
            dataKey={asset.id}
            stroke={color}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            {...CHART_MOTION}
            activeDot={pin.released || past ? false : ringed(color)}
            dot={(props: DotItemDotProps) =>
              props.index === lastIdx ? (
                <circle cx={props.cx} cy={props.cy} {...ringed(color)} />
              ) : (
                <g />
              )
            }
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
