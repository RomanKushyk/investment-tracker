import { TriangleAlert } from 'lucide-react';

import { useT } from '../../i18n/useT';

// A short ledger is a caution, not an error: wave 11's C2, a `warn` glyph and `ink` words. One
// line where it fits, wrapping in a narrow card rather than overflowing it.
export function CashShortChip({ className = '' }: { className?: string }) {
  const t = useT();
  return (
    <span
      role="status"
      title={t.analytics.cashShortDetail}
      className={`inline-flex max-w-full animate-in items-start gap-[5px] text-label font-semibold text-ink duration-200 zoom-in-95 fade-in ${className}`}
    >
      <TriangleAlert size={14} strokeWidth={2.25} aria-hidden className="shrink-0 text-warn" />
      <span>
        {t.analytics.cashShort}
        <span className="sr-only"> — {t.analytics.cashShortDetail}</span>
      </span>
    </span>
  );
}
