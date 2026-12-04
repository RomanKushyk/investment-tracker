import type { ColorKey } from '@quirenote/core/types';

const TINT: Record<ColorKey, string> = {
  c1: 'bg-c1-tint text-c1-tint-text',
  c2: 'bg-c2-tint text-c2-tint-text',
  c3: 'bg-c3-tint text-c3-tint-text',
  c4: 'bg-c4-tint text-c4-tint-text',
  c5: 'bg-c5-tint text-c5-tint-text',
  c6: 'bg-c6-tint text-c6-tint-text',
  c7: 'bg-c7-tint text-c7-tint-text',
  c8: 'bg-c8-tint text-c8-tint-text',
};

// `size` is a variant, not a free number, for the same reason `Card.radius` is: each size
// belongs to a call site, and nothing else needs one.
const SIZE = {
  34: 'size-[34px] text-small',
  44: 'size-[44px] text-body',
  48: 'size-[48px] text-body',
};

export function AssetAvatar({
  code,
  colorKey,
  size = 34,
}: {
  code: string;
  colorKey: ColorKey;
  size?: 34 | 44 | 48;
}) {
  return (
    <div
      className={`grid flex-none place-items-center rounded-full font-bold ${SIZE[size]} ${TINT[colorKey]}`}
    >
      {code}
    </div>
  );
}
