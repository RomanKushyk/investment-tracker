import type { ColorKey } from '@quirenote/core/types';

type TagVariant = ColorKey | 'payout-dividend' | 'payout-coupon';

// The radius is proportional and NOT a capsule, taken off the RENDERED height: the label
// role's line plus this padding is the tag the tables spec signs. *Shape system*
const TINT: Record<TagVariant, string> = {
  c1: 'bg-c1-tint text-c1-tint-text',
  c2: 'bg-c2-tint text-c2-tint-text',
  c3: 'bg-c3-tint text-c3-tint-text',
  c4: 'bg-c4-tint text-c4-tint-text',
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
