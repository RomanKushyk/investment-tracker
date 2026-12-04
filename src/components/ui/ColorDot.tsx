import type { ColorKey } from '@quirenote/core/types';

const BG: Record<ColorKey, string> = {
  c1: 'bg-c1',
  c2: 'bg-c2',
  c3: 'bg-c3',
  c4: 'bg-c4',
};

export function ColorDot({ colorKey }: { colorKey: ColorKey }) {
  return <span className={`size-2.5 flex-none rounded-full ${BG[colorKey]}`} />;
}
