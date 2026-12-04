// Chart paint as CSS var() strings, not hex: SVG fill/stroke presentation
// attributes resolve var(), so charts re-theme with the tokens.
import type { ColorKey } from './types';

export const SERIES: Record<
  ColorKey,
  { main: string; tint: string; tintText: string; label: string }
> = {
  c1: {
    main: 'var(--color-chart-c1)',
    tint: 'var(--color-chart-c1-tint)',
    tintText: 'var(--color-chart-c1-tint-text)',
    label: 'var(--color-chart-c1-label)',
  },
  c2: {
    main: 'var(--color-chart-c2)',
    tint: 'var(--color-chart-c2-tint)',
    tintText: 'var(--color-chart-c2-tint-text)',
    label: 'var(--color-chart-c2-label)',
  },
  c3: {
    main: 'var(--color-chart-c3)',
    tint: 'var(--color-chart-c3-tint)',
    tintText: 'var(--color-chart-c3-tint-text)',
    label: 'var(--color-chart-c3-label)',
  },
  c4: {
    main: 'var(--color-chart-c4)',
    tint: 'var(--color-chart-c4-tint)',
    tintText: 'var(--color-chart-c4-tint-text)',
    label: 'var(--color-chart-c4-label)',
  },
  c5: {
    main: 'var(--color-chart-c5)',
    tint: 'var(--color-chart-c5-tint)',
    tintText: 'var(--color-chart-c5-tint-text)',
    label: 'var(--color-chart-c5-label)',
  },
  c6: {
    main: 'var(--color-chart-c6)',
    tint: 'var(--color-chart-c6-tint)',
    tintText: 'var(--color-chart-c6-tint-text)',
    label: 'var(--color-chart-c6-label)',
  },
  c7: {
    main: 'var(--color-chart-c7)',
    tint: 'var(--color-chart-c7-tint)',
    tintText: 'var(--color-chart-c7-tint-text)',
    label: 'var(--color-chart-c7-label)',
  },
  c8: {
    main: 'var(--color-chart-c8)',
    tint: 'var(--color-chart-c8-tint)',
    tintText: 'var(--color-chart-c8-tint-text)',
    label: 'var(--color-chart-c8-label)',
  },
};

// New assets cycle: COLOR_KEYS[existingAssetCount % COLOR_KEYS.length]
export const COLOR_KEYS: ColorKey[] = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8'];

export const CHART = {
  // Gain and loss belong to DELTAS (*Interaction rules*), and total capital over
  // time has no direction to report, so the capital line reads the accent instead.
  accent: 'var(--color-chart-accent)',
  neg: 'var(--color-chart-neg)',
  hairline: 'var(--color-chart-hairline)',
  faint: 'var(--color-chart-faint)',
  muted: 'var(--color-chart-muted)',
  ink: 'var(--color-chart-ink)',
  // The ring under a marker, and the crosshair and the 0 % line (`charts.md` § Signed › Anatomy).
  card: 'var(--color-chart-card)',
  fieldBorder: 'var(--color-chart-field-border)',
};

// A payout type's own paint, apart from `SERIES`: re-valuing an asset moves no payout.
export const PAYOUT = {
  dividend: 'var(--color-chart-payout-dividend)',
  coupon: 'var(--color-chart-payout-coupon)',
};

// Rows in the surface's ink, not recharts' per-series paint: a series' fill or stroke is not a
// text colour, so a row's key carries its colour and its name ties it to its series.
export const CHART_TOOLTIP_ITEM = { color: 'var(--color-ink)' };

// The hover indicator, which recharts would draw as an rgba wash no theme reaches: bar charts fill
// the hovered category's band, line and area charts stroke the crosshair.
export const CHART_CURSOR_FILL = { fill: CHART.hairline };
export const CHART_CURSOR_LINE = { stroke: CHART.fieldBorder, strokeWidth: 1 };
