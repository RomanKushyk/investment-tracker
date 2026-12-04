type TagVariant = 'neutral' | 'payout-dividend' | 'payout-coupon';

// The radius is proportional and NOT a capsule, taken off the RENDERED height: the label
// role's line plus this padding is the tag the tables spec signs. *Shape system*
const TINT: Record<TagVariant, string> = {
  // A veil, not a plate: it rides the zebra and the hover, so it stands the same step off every row.
  neutral: 'bg-ink/6 text-ink',
  'payout-dividend': 'bg-payout-dividend-tint text-payout-dividend-tint-text',
  'payout-coupon': 'bg-payout-coupon-tint text-payout-coupon-tint-text',
};

export function Tag({ variant, children }: { variant: TagVariant; children: string }) {
  return (
    <span
      className={`inline-block rounded-[6px] px-2.5 py-1 font-sans text-label font-semibold whitespace-nowrap ${TINT[variant]}`}
    >
      {children}
    </span>
  );
}
