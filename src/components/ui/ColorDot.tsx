import type { ColorKey } from '@quirenote/core/types';

const BG: Record<ColorKey, string> = {
  c1: 'bg-c1',
  c2: 'bg-c2',
  c3: 'bg-c3',
  c4: 'bg-c4',
  c5: 'bg-c5',
  c6: 'bg-c6',
  c7: 'bg-c7',
  c8: 'bg-c8',
};

export function ColorDot({ colorKey }: { colorKey: ColorKey }) {
  return <span className={`size-2.5 flex-none rounded-full ${BG[colorKey]}`} />;
}
