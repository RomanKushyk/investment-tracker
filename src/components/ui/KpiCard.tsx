import type { CSSProperties, ReactNode } from 'react';

// One glass, no tones, tokens only (`sidebar-plane.test.ts` holds this file to that by name).
// Padding 23 / 21: the glass's 1px edge is drawn inset over it; the content sits 22 / 20 inside.

type ValueSize = 'lg' | 'md' | 'sm' | 'income';

const VALUE_SIZE: Record<ValueSize, string> = {
  lg: 'text-title',
  md: 'text-kpi',
  sm: 'text-kpi',
  income: 'text-display-income',
};

// `valueSize` and `variant` are explicit variants, not className overrides, so a caller cannot end
// up with two same-property utilities fighting over generated-CSS order. A `tile` is shell.md's H2:
// 16 inside the edge, the lines 8 apart, the value at the display row's tile size, 22 below md.
export function KpiCard({
  label,
  value,
  valueSize = 'lg',
  variant = 'card',
  valueClassName = '',
  sub,
  subClassName = 'text-muted',
  className = '',
  style,
}: {
  label: string;
  value: ReactNode;
  valueSize?: ValueSize;
  variant?: 'card' | 'tile';
  valueClassName?: string;
  sub?: ReactNode;
  subClassName?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const tile = variant === 'tile';
  return (
    <div
      className={`rounded-3xl glass text-ink transition-control ${tile ? 'flex flex-col gap-2 p-[17px]' : 'px-[23px] py-[21px]'} ${className}`}
      style={style}
    >
      <div className="text-label-figure text-muted">{label}</div>
      <div
        className={`font-display ${tile ? 'text-display-tile max-md:text-kpi' : VALUE_SIZE[valueSize]} ${valueClassName}`}
      >
        {value}
      </div>
      {sub != null && (
        <div className={`${tile ? '' : 'mt-0.5'} text-small ${subClassName}`}>{sub}</div>
      )}
    </div>
  );
}
